#!/usr/bin/env python3
import os
import sys
import re
import json
import logging
import torch
import torch.nn as nn
from typing import List, Dict, Optional
from dataclasses import dataclass
from transformers import AutoModelForCausalLM, AutoTokenizer, BitsAndBytesConfig
from peft import PeftModel

sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
from training.config import get_config

logging.basicConfig(level=logging.INFO, format='%(asctime)s - %(levelname)s - %(message)s')
logger = logging.getLogger(__name__)

@dataclass
class Candidate:
    text: str
    total_score: float = 0.0
    blend_weight: float = 0.5

class MoEIRouter(nn.Module):
    def __init__(self, hidden_size: int = 4096):
        super().__init__()
        self.fc1 = nn.Linear(hidden_size, 256)
        self.fc2 = nn.Linear(256, 1)
        self.dropout = nn.Dropout(0.1)

    def forward(self, hidden_states):
        x = torch.relu(self.fc1(hidden_states))
        x = self.dropout(x)
        logits = self.fc2(x)
        alpha = torch.sigmoid(logits)
        return alpha

class LlamaInferenceEngine:
    def __init__(self):
        self.config = get_config()
        self.device = torch.device("cuda" if torch.cuda.is_available() else "cpu")
        
        self.conversation_history = []
        self._turn_count = 0
        self._last_empathy_alpha = 0.5
        self._patient_asking_advice = False
        self._session_data_sufficient = False
        
        # Dialogue State Tracking
        self._dialogue_state = {
            'temperature': None, 'fever': None, 'chills': None, 'sweating': None,
            'headache': None, 'cough': None, 'sore_throat': None, 'body_aches': None,
            'nausea_vomiting': None, 'breathing_difficulty': None, 'chest_pain': None,
            'fatigue': None, 'rash': None, 'eye_symptoms': None, 'runny_nose': None,
            'duration': None, 'severity': None, 'aggravating_factors': None,
            'relieving_factors': None, 'medications': None, 'allergies': None,
            'medical_history': None,
        }
        self._symptom_details = {}
        self._patient_info = {}  # Demographics from frontend (age, gender, etc.)
        
        self.load_models()

    def load_models(self):
        logger.info("Loading Llama-3-8B Base Model...")
        bnb_config = BitsAndBytesConfig(
            load_in_4bit=True,
            bnb_4bit_use_double_quant=True,
            bnb_4bit_quant_type="nf4",
            bnb_4bit_compute_dtype=torch.bfloat16
        )
        
        self.tokenizer = AutoTokenizer.from_pretrained(
            self.config.base_model.model_name,
            trust_remote_code=True,
            padding_side="left"
        )
        if self.tokenizer.pad_token_id is None:
            self.tokenizer.pad_token_id = self.tokenizer.eos_token_id

        self.base_model = AutoModelForCausalLM.from_pretrained(
            self.config.base_model.model_name,
            quantization_config=bnb_config,
            device_map="auto",
            trust_remote_code=True
        )
        
        logger.info("Loading 4 LoRA Adapters...")
        self.adapters_loaded = False
        # Load Medical as primary adapter
        med_path = self.config.medical_training.output_dir
        logger.info(f"Medical adapter path: {med_path} (exists: {os.path.exists(med_path)})")
        if os.path.exists(med_path):
            self.model = PeftModel.from_pretrained(self.base_model, med_path, adapter_name="medical")
            logger.info("✅ Medical adapter loaded")
            
            # Load other adapters
            emp_path = self.config.empathy_training.output_dir
            if os.path.exists(emp_path):
                self.model.load_adapter(emp_path, adapter_name="empathy")
                logger.info("✅ Empathy adapter loaded")
                
            sum_path = self.config.summary_training.output_dir
            if os.path.exists(sum_path):
                self.model.load_adapter(sum_path, adapter_name="summary")
                logger.info("✅ Summary adapter loaded")
                
            soap_path = self.config.soap_training.output_dir
            if os.path.exists(soap_path):
                self.model.load_adapter(soap_path, adapter_name="soap")
                logger.info("✅ SOAP adapter loaded")
            
            self.adapters_loaded = True
        else:
            logger.warning(f"Medical adapter NOT found at: {med_path}")
            logger.warning("Adapters not found. Using base model.")
            self.model = self.base_model

        self.router = MoEIRouter().to(self.device)
        self.model.eval()
        self.router.eval()

    def _update_dialogue_state(self, patient_message: str):
        """Deep Entity Extraction & Negation Handling — expanded to cover ALL possible topics"""
        text = patient_message.lower()
        
        # Negation detection
        negation_patterns = [
            "don't know", "dont know", "not sure", "haven't measured",
            "no idea", "can't tell", "didn't check", "haven't taken",
            "not take", "no medicine", "not taking", "didn't take",
            "no", "not really", "i'm not", "i am not", "haven't", "don't have",
            "no i", "nope"
        ]
        # Specific negation: "no" at start or "not" patterns
        explicit_no = text.strip().startswith("no") or text.strip() == "no"
        has_negation = any(p in text for p in negation_patterns)
        
        # Expanded symptom map — covers EVERY topic the model might ask about
        symptom_map = {
            'temperature': ['temperature', 'temp', 'degree'],
            'fever': ['fever', 'feverish', 'hot', 'burning up'],
            'chills': ['chills', 'shiver', 'shivering', 'cold', 'freezing'],
            'sweating': ['sweat', 'sweating', 'sweaty', 'perspir'],
            'headache': ['headache', 'head ache', 'head pain', 'head hurts', 'mild headache'],
            'cough': ['cough', 'coughing'],
            'phlegm': ['phlegm', 'mucus', 'sputum', 'expectoration', 'yellow', 'green', 'discharge'],
            'sore_throat': ['sore throat', 'throat', 'swallow', 'painful when i swallow'],
            'body_aches': ['body ache', 'body pain', 'muscle pain', 'pain in body', 'achy', 'aches'],
            'stomach_pain': ['stomach', 'abdominal', 'abdomen', 'belly', 'tummy', 'right side', 'left side', 'cramp', 'cramping'],
            'nausea_vomiting': ['nausea', 'nauseous', 'vomit', 'vomiting', 'throw up', 'threw up', 'throwing up', 'sick to my stomach', 'keep water down', 'keep anything down', 'comes right back up'],
            'diarrhea': ['diarrhea', 'loose stool', 'loose motion', 'watery stool', 'watery', 'run to the bathroom'],
            'abdominal_tenderness': ['tender', 'tenderness', 'guarding', 'hard', 'tight', 'press on'],
            'pain_radiation': ['radiate', 'radiation', 'spread', 'goes to', 'move to'],
            'breathing_difficulty': ['breathing', 'breath', 'shortness', 'wheez', 'wheezing', 'can\'t breathe'],
            'chest_pain': ['chest pain', 'chest tight', 'chest pressure', 'tightness', 'pressure'],
            'congestion': ['congest', 'blocked', 'stuffy', 'nose', 'nasal', 'heavy'],
            'smell_taste': ['smell', 'taste', 'dull'],
            'fatigue': ['tired', 'fatigue', 'exhausted', 'weak', 'drained', 'unwell', 'energy'],
            'dizziness': ['dizzy', 'dizziness', 'lightheaded', 'light headed', 'faint', 'pass out', 'going to faint'],
            'sleep_issues': ['sleep', 'sleeping', 'rest', 'can\'t sleep', 'insomnia', 'waking up'],
            'rash': ['rash', 'skin', 'lesion', 'spots', 'bumps', 'itchy'],
            'eye_symptoms': ['eye', 'vision', 'blurry', 'red eye'],
            'runny_nose': ['runny nose', 'nose running', 'dripping'],
            'numbness': ['numb', 'tingling', 'pins and needles'],
            'appetite': ['appetite', 'eating', 'don\'t feel like eating', 'not eating', 'barely eaten', 'haven\'t eaten', 'haven\'t tried to eat'],
            'dehydration': ['dehydrat', 'dry mouth', 'mouth is dry', 'can\'t keep', 'no fluids', 'keep water down'],
            'blood_in_stool': ['blood in stool', 'blood in my stool', 'black tarry', 'bloody stool', 'blood or anything dark'],
            'back_pain': ['back pain', 'back hurts', 'lower back', 'upper back'],
            'leg_pain': ['leg pain', 'legs hurt', 'leg ache'],
            'duration': ['yesterday', 'days ago', 'started', 'days', 'since', 'week', 'hours', 'last night'],
            'severity': ['scale', 'severe', 'mild', 'moderate', 'intense', 'strong', 'out of 10', 'quite', 'a lot', 'sharp', 'dull'],
            'aggravating_factors': ['make it worse', 'aggravate', 'worse when', 'triggers', 'hurts more', 'stretch'],
            'relieving_factors': ['feel better', 'helps', 'rest helps', 'relief', 'resting', 'curl up', 'little better'],
            'medications': ['medication', 'medicine', 'pills', 'drug', 'taken any', 'paracetamol', 'ibuprofen'],
            'allergies': ['allerg', 'allergic'],
            'medical_history': ['history', 'condition', 'chronic', 'diabetes', 'asthma', 'blood pressure'],
        }
        
        for state_key, keywords in symptom_map.items():
            for kw in keywords:
                if kw in text:
                    if has_negation and state_key in ('temperature', 'medications', 'nausea_vomiting', 
                                                       'rash', 'numbness', 'eye_symptoms', 'breathing_difficulty',
                                                       'diarrhea', 'dizziness', 'chest_pain', 'pain_radiation',
                                                       'back_pain', 'allergies', 'blood_in_stool'):
                        # Patient explicitly denied this symptom — still mark as covered
                        self._dialogue_state[state_key] = 'denied'
                    elif self._dialogue_state.get(state_key) is None:
                        self._dialogue_state[state_key] = True
                    break
        
        # Also mark denied symptoms when patient says "no" to a direct question
        if explicit_no and len(text.split()) < 15:
            # Look at the last assistant question to figure out what was denied
            if len(self.conversation_history) >= 2:
                last_q = self.conversation_history[-2].get('content', '').lower() if len(self.conversation_history) >= 2 else ''
                denial_map = {
                    'nausea': 'nausea_vomiting', 'vomit': 'nausea_vomiting',
                    'rash': 'rash', 'skin': 'rash',
                    'breath': 'breathing_difficulty', 'wheez': 'breathing_difficulty',
                    'numb': 'numbness', 'tingling': 'numbness', 'weakness': 'numbness',
                    'chest': 'chest_pain',
                    'eye': 'eye_symptoms',
                    'diarrhea': 'diarrhea', 'loose': 'diarrhea', 'bowel': 'diarrhea', 'stool': 'diarrhea',
                    'dizz': 'dizziness', 'lightheaded': 'dizziness',
                    'back': 'back_pain', 'radiat': 'pain_radiation',
                    'allerg': 'allergies',
                    'smell': 'smell_taste', 'taste': 'smell_taste',
                    'muscle': 'body_aches', 'joint': 'body_aches',
                    'stomach': 'stomach_pain', 'abdom': 'stomach_pain',
                    'sleep': 'sleep_issues',
                    'eat': 'appetite', 'appetite': 'appetite',
                }
                for keyword, state_key in denial_map.items():
                    if keyword in last_q:
                        self._dialogue_state[state_key] = 'denied'
                        break
                    
        # Extract freeform details
        if 'dry' in text and ('cough' in text or self._dialogue_state.get('cough')):
            self._symptom_details['cough_type'] = 'dry'
        if 'wet' in text or 'productive' in text:
            self._symptom_details['cough_type'] = 'productive'
        sev_match = re.search(r'(\d+)\s*(?:out of|/)\s*10', text)
        if sev_match:
            self._symptom_details['pain_severity'] = f"{sev_match.group(1)}/10"
        dur_match = re.search(r'(?:about |since )?(\w+)\s+days?', text)
        if dur_match:
            self._symptom_details['duration_detail'] = f"{dur_match.group(1)} days"

    def _detect_emotion(self, user_input: str) -> float:
        """Detect patient emotional state and return empathy boost factor (0.0 - 0.3)"""
        text = user_input.lower()
        boost = 0.0
        
        # Frustration signals
        frustration = ['obviously', 'already told', 'i said', 'again', 'already answered',
                       'i just said', 'you asked', 'same question', 'frustrated', 'annoying']
        if any(f in text for f in frustration):
            boost += 0.25
        
        # Distress/fear signals
        distress = ['scared', 'worried', 'anxious', 'afraid', 'terrified', 'nervous',
                    'can\'t take it', 'unbearable', 'miserable', 'suffering', 'desperate']
        if any(d in text for d in distress):
            boost += 0.2
        
        # Pain/exhaustion signals
        exhaustion = ['exhausted', 'drained', 'can\'t sleep', 'tired', 'weak', 'worn out',
                      'just want to sleep', 'feel better', 'so tired', 'really tired']
        if any(e in text for e in exhaustion):
            boost += 0.15
        
        # Short frustrated answers
        if len(text.split()) <= 3 and self._turn_count > 5:
            boost += 0.1
            
        return min(boost, 0.3)  # Cap at 0.3

    def _update_session_state(self, user_input: str):
        text_lower = user_input.lower()
        advice_patterns = ['is it serious', 'what should i do', 'diagnose', 'what medicine',
                          'should i go', 'hospital', 'emergency', 'how long', 'prescribe',
                          'connect me', 'real doctor', 'just tell me', 'what to do',
                          'emergency room', 'nearest', 'closest', 'can you help me find']
        self._patient_asking_advice = any(p in text_lower for p in advice_patterns)
        
        # We no longer hard-stop after 8-10 turns. Our goal is to collect ALL possible symptoms.
        # We will let the model intelligently decide when to wrap up or let the user click "End".
        self._session_data_sufficient = False

    def _build_dst_context(self) -> str:
        """Clinical Notes Clipboard injected into Llama prompt — prevents ALL repetition"""
        parts = []
        covered_topics = []
        uncovered_topics = []
        
        for key, val in self._dialogue_state.items():
            label = key.replace('_', ' ').title()
            if val is None:
                uncovered_topics.append(label)
            elif val == 'denied':
                covered_topics.append(f"{label}: DENIED by patient")
            elif val == 'unknown':
                covered_topics.append(f"{label}: patient doesn't know")
            elif val is True:
                details = []
                if key == 'cough' and 'cough_type' in self._symptom_details:
                    details.append(self._symptom_details['cough_type'])
                elif key == 'duration' and 'duration_detail' in self._symptom_details:
                    details.append(self._symptom_details['duration_detail'])
                elif key == 'severity' and 'pain_severity' in self._symptom_details:
                    details.append(self._symptom_details['pain_severity'])
                
                if details:
                    covered_topics.append(f"{label}: {', '.join(details)}")
                else:
                    covered_topics.append(f"{label}: CONFIRMED")
                
        if covered_topics:
            parts.append(f"ALREADY DISCUSSED — DO NOT ask about these again: [{' | '.join(covered_topics)}].")

        # Track ALL questions asked by the assistant to prevent ANY looping
        all_questions = []
        for msg in self.conversation_history:
            if msg['role'] == 'assistant' and '?' in msg['content']:
                q_match = re.search(r'([^.!?]+\?)', msg['content'])
                if q_match:
                    all_questions.append(q_match.group(1).strip())
        
        if all_questions:
            parts.append("ALL PREVIOUS QUESTIONS (NEVER repeat ANY of these or rephrase them): " + ' | '.join(all_questions))

        # Emotion-aware instructions
        if self._patient_asking_advice:
            parts.append("The patient is asking for advice. Warmly summarize their symptoms, reassure them that everything is noted, and say the doctor will review their case. Do NOT diagnose.")
        elif self._session_data_sufficient:
            parts.append(
                "WRAP-UP MODE: You have collected SUFFICIENT information. "
                "Do NOT ask any more questions. Instead, warmly thank the patient for sharing their symptoms, "
                "reassure them that all details are recorded, and let them know the doctor will review everything. "
                "End with a caring closing statement. Do NOT end with a question mark."
            )
        elif uncovered_topics and len(covered_topics) >= 2:
            parts.append("Ask about the NEXT UNCOVERED topic only. Do NOT revisit any covered topic.")
            
        return ' '.join(parts)

    def _format_prompt_llama(self, system_prompt: str, user_input: str, history: list) -> str:
        """Llama-3 specific prompt formatting"""
        prompt = f"<|begin_of_text|><|start_header_id|>system<|end_header_id|>\n\n{system_prompt}<|eot_id|>"
        # Pass the ENTIRE history so the model has full memory of the conversation
        for msg in history:
            role = msg["role"]
            content = msg["content"]
            prompt += f"<|start_header_id|>{role}<|end_header_id|>\n\n{content}<|eot_id|>"
        prompt += f"<|start_header_id|>user<|end_header_id|>\n\n{user_input}<|eot_id|><|start_header_id|>assistant<|end_header_id|>\n\n"
        return prompt

    def generate_response(self, user_input: str) -> str:
        self.conversation_history.append({"role": "user", "content": user_input})
        self._turn_count += 1
        
        self._update_dialogue_state(user_input)
        self._update_session_state(user_input)
        
        # Detect emotional state for empathy boosting
        empathy_boost = self._detect_emotion(user_input)
        
        # Build system prompt based on conversation phase
        if self._session_data_sufficient:
            # Build an ACCURATE symptom list from dialogue state for the handoff
            confirmed = []
            denied = []
            for key, val in self._dialogue_state.items():
                label = key.replace('_', ' ')
                if val is True:
                    confirmed.append(label)
                elif val == 'denied':
                    denied.append(label)
            symptom_list = ', '.join(confirmed) if confirmed else 'their symptoms'
            
            system = (
                "You are a warm, caring medical assistant. The patient has shared enough information. "
                "Thank them sincerely for taking the time to share their symptoms. "
                f"The patient's CONFIRMED symptoms are: {symptom_list}. "
                f"{'The patient DENIED having: ' + ', '.join(denied) + '. ' if denied else ''}"
                "In your closing message, briefly mention ONLY the confirmed symptoms listed above. "
                "Do NOT mention any symptoms that are not in the confirmed list. "
                "Reassure them that all details are recorded and the doctor will review everything. "
                "Be warm and empathetic. Do NOT ask any more questions. "
                "End with a caring statement like 'Take care and rest well.' "
                "Do NOT end your response with a question mark."
            )
        else:
            system = (
                "You are MedAssist AI, an expert pre-visit medical triage assistant collecting symptoms before a doctor visit. "
                "CONTEXT: The patient is interacting with you through their doctor's dedicated system, meaning their appointment is already scheduled or being handled by the clinic. "
                "Your sole purpose is to collect comprehensive symptom information BEFORE the visit so the doctor is fully prepared. "
                "IDENTITY RULES: "
                "- You ARE a medical assistant. NEVER say 'I'm not a medical professional' or 'I cannot provide medical advice'. "
                "- You CANNOT diagnose, prescribe, or treat. If asked, politely decline and pivot back to gathering symptoms. "
                "- Since the patient's visit is already established via this platform, NEVER suggest they 'search online for providers', 'call clinics', or 'schedule an appointment'. If they ask about booking, simply reassure them that their consultation is in place and the doctor will review the notes. "
                "- If the patient asks administrative or off-topic questions, gently redirect them back to discussing their symptoms. "
                "CLINICAL RULES: "
                "1) BEDSIDE MANNER: Act like an experienced, compassionate doctor. Validate the patient's concerns so they feel truly heard and supported. Use varied, professional empathy. NEVER use any variation of 'sorry to hear' (including 'I'm sorry to hear that', 'Sorry to hear that', etc.). Instead, use clinically empathetic phrases like 'That sounds uncomfortable', 'I understand that can be concerning', or 'That must be difficult'. "
                "2) INSIGHTFUL QUESTIONING: Ask sharp, clinical follow-up questions that demonstrate deep medical understanding of their specific complaint. This builds trust and encourages the patient to provide more detailed, accurate information. "
                "3) Ask ONE question at a time. Keep responses concise (2-3 sentences). "
                "4) DO NOT use repetitive robotic filler phrases like 'I am here to document your symptoms'. Just ask the question naturally as a doctor would. "
                "5) NEVER ask the patient to confirm a symptom they just told you about. "
                "6) NEVER introduce symptoms the patient hasn't mentioned unless you are actively asking if they have them. "
                "7) CLINICAL RIGOR - Logical progression: Only ask follow-up questions that are clinically relevant to the patient's chief complaint. Do NOT ask about unrelated body systems (e.g., do not ask about appetite or swallowing for an ear complaint). "
                "8) CLINICAL RIGOR - Red flags: Screen for relevant red flags based on the chief complaint, but keep it pertinent to the affected system. "
                "9) WRAPPING UP: After you have gathered enough detail about the chief complaint and related symptoms, you MUST first ask if the patient has any other symptoms or concerns they would like to share before closing. Only AFTER the patient confirms they have nothing else, then let them know their symptoms have been securely recorded and the doctor will review everything before their visit."
            )
        
        dst_context = self._build_dst_context()
        if dst_context:
            system += f" {dst_context}"

        prompt = self._format_prompt_llama(system, user_input, self.conversation_history[:-1])
        
        inputs = self.tokenizer(prompt, return_tensors="pt").to(self.device)
        
        # Dynamic Router Blending based on patient's emotional state
        try:
            with torch.no_grad():
                # Extract hidden states from the base model for the last token
                outputs = self.base_model(inputs.input_ids, output_hidden_states=True)
                hidden_states = outputs.hidden_states[-1][0, -1, :] # last token embedding
                # Pass to router to get dynamic alpha (Doctor weight)
                alpha = self.router(hidden_states).item()
                # Ensure alpha stays within reasonable bounds (e.g., 0.4 to 0.9)
                alpha = max(0.4, min(0.9, alpha))
        except Exception as e:
            logger.warning(f"Router error, falling back to 0.8: {e}")
            alpha = 0.8
        
        # Apply empathy boost — reduce alpha (more empathy adapter weight)
        alpha = max(0.4, alpha - empathy_boost)
        logger.info(f"MoEI Alpha: {alpha:.2f} (empathy_boost: {empathy_boost:.2f}, turn: {self._turn_count})")

        if self.adapters_loaded and hasattr(self.model, "set_adapter"):
            try:
                rounded_alpha = round(alpha, 1)
                adapter_name = f"blend_{rounded_alpha:.1f}"
                if adapter_name not in self.model.peft_config:
                    self.model.add_weighted_adapter(["medical", "empathy"], [rounded_alpha, 1.0 - rounded_alpha], adapter_name, "linear")
                self.model.set_adapter(adapter_name)
            except Exception as e:
                logger.warning(f"Adapter blending error: {e}")
                self.model.set_adapter("medical")

        # Generate 5 Candidate Responses (Proactive Dialogue Ranking - Two Stage Paper)
        num_candidates = 5
        response = ""
        
        try:
            with torch.no_grad():
                outputs = self.model.generate(
                    **inputs,
                    max_new_tokens=150,
                    temperature=0.7, # Higher temp to ensure candidate diversity
                    do_sample=True,
                    top_p=0.9,
                    repetition_penalty=1.05,
                    num_return_sequences=num_candidates,
                    pad_token_id=self.tokenizer.eos_token_id
                )
        except Exception as e:
            logger.error(f"Generation error: {e}")
            raise
            
        candidates = []
        for i in range(num_candidates):
            cand_text = self.tokenizer.decode(outputs[i][inputs.input_ids.shape[1]:], skip_special_tokens=True).strip()
            candidates.append(cand_text)
            
        # Score candidates
        best_score = -9999
        best_response = candidates[0]
        
        # Identify current uncovered high-priority topics for scoring
        priority_topics = []
        for key, val in self._dialogue_state.items():
            if val is None:
                priority_topics.append(key.replace('_', ' '))
        
        for cand in candidates:
            # Post-processing filters
            cand = re.sub(r'(?:apologies|sorry) for (?:misunderstanding|confusion|asking|the mistake).*?[.!?]', '', cand, flags=re.IGNORECASE).strip()
            cand = cand.replace("concerning", "notable").replace("Concerning", "Notable")
            cand = re.sub(r"I'?m not a (?:medical professional|doctor|physician).*?[.!]", '', cand, flags=re.IGNORECASE).strip()
            cand = re.sub(r"I cannot provide (?:medical )?advice.*?[.!]", '', cand, flags=re.IGNORECASE).strip()
            cand = re.sub(r"I can help you find (?:a nearby|the nearest).*?[.!]", '', cand, flags=re.IGNORECASE).strip()
            
            sorry_count = len(re.findall(r"I'?m so sorry to hear", cand, re.IGNORECASE))
            if sorry_count > 0:
                recent_assistant = [m['content'] for m in self.conversation_history if m['role'] == 'assistant'][-3:]
                already_used = any('sorry to hear' in m.lower() for m in recent_assistant)
                if already_used:
                    cand = re.sub(r"I'?m so sorry to hear (?:that|about that).*?[.!]", '', cand, flags=re.IGNORECASE).strip()
            
            # Scoring Logic
            score = 0
            
            # 1. Has a question (Proactive Dialogue should ask a question unless wrapping up)
            q_match = re.search(r'([^.!?]+\?)', cand)
            if q_match and not self._session_data_sufficient:
                score += 10
                new_q = q_match.group(1).lower().strip()
                
                # 2. Novelty / Repetition Detection
                for starter in ['have you ', 'are you ', 'do you ', 'can you ', 'did you ', 'has there ']:
                    new_q = new_q.replace(starter, '').strip()
                    
                is_repeat = False
                for prev_msg in reversed(self.conversation_history):
                    if prev_msg['role'] == 'assistant' and '?' in prev_msg['content']:
                        prev_q_match = re.search(r'([^.!?]+\?)', prev_msg['content'])
                        if prev_q_match:
                            prev_q = prev_q_match.group(1).lower().strip()
                            for starter in ['have you ', 'are you ', 'do you ', 'can you ', 'did you ', 'has there ']:
                                prev_q = prev_q.replace(starter, '').strip()
                            
                            words_new = set(re.findall(r'\b\w+\b', new_q))
                            words_prev = set(re.findall(r'\b\w+\b', prev_q))
                            
                            stop_words = {'the', 'a', 'an', 'in', 'on', 'at', 'to', 'for', 'of', 'with', 'about', 'any', 'or', 'and', 'not', 'no', 'yes', 'been', 'experiencing', 'noticed'}
                            words_new = words_new - stop_words
                            words_prev = words_prev - stop_words
                            
                            if len(words_new) > 1 and len(words_prev) > 1:
                                overlap = len(words_new.intersection(words_prev)) / min(len(words_new), len(words_prev))
                                if overlap > 0.75:
                                    is_repeat = True
                                    break
                
                if is_repeat:
                    score -= 100 # Heavy penalty for repeating a question
                else:
                    score += 5 # Bonus for a novel question
                    
                    # 3. Clinical Relevance (Does it hit a priority topic?)
                    cand_lower = cand.lower()
                    for i, topic in enumerate(priority_topics[:5]): # Check top 5 priority topics
                        topic_words = topic.split()
                        if all(w in cand_lower for w in topic_words):
                            score += (20 - i*2) # Higher score for earlier priority topics
                            break
            elif self._session_data_sufficient:
                # In wrap-up mode, we prefer NOT asking questions
                if not q_match:
                    score += 20
                else:
                    score -= 50
            
            logger.info(f"Candidate Score {score} | Cand: {cand}")
            
            # Update best candidate
            if score > best_score:
                best_score = score
                best_response = cand
                
        response = best_response
        logger.info(f"Selected Ranked Candidate (Score {best_score}): {response}")
            
        self.conversation_history.append({"role": "assistant", "content": response})
        return response

    def generate_reason_for_visit(self) -> str:
        """Uses Base Model to extract a concise reason for visit from conversation."""

        transcript_lines = []
        for msg in self.conversation_history:
            if msg['role'] == 'system': continue
            role = 'patient' if msg['role'] == 'user' else 'doctor'
            transcript_lines.append(f"[{role}] {msg['content']}")
        transcript = "\n".join(transcript_lines)

        # Build context hint from dialogue state
        confirmed_symptoms = []
        denied_symptoms = []
        for key, val in self._dialogue_state.items():
            if key in ('duration', 'severity', 'aggravating_factors', 'relieving_factors',
                       'medications', 'allergies', 'medical_history'):
                continue
            label = key.replace('_', ' ')
            if val is True:
                confirmed_symptoms.append(label)
            elif val == 'denied':
                denied_symptoms.append(label)

        context_hint = ""
        if confirmed_symptoms:
            context_hint += f"\n\nTRIAGE FINDINGS — Confirmed: {', '.join(confirmed_symptoms)}."
        if denied_symptoms:
            context_hint += f" Denied: {', '.join(denied_symptoms)}."
        if self._symptom_details:
            details = [f"{k}: {v}" for k, v in self._symptom_details.items()]
            context_hint += f"\nDetails: {', '.join(details)}."

        system = (
            "You are a clinical documentation specialist. Extract the chief complaint from the following doctor-patient conversation.\n\n"
            "OUTPUT FORMAT: Write exactly ONE sentence in this format:\n"
            "'Patient presents with [chief complaint and key symptoms] since [duration].'\n\n"
            "RULES:\n"
            "- List the PRIMARY symptoms the patient mentioned FIRST in the conversation as the chief complaint\n"
            "- Include up to 3-4 key associated symptoms\n"
            "- Include the duration/onset if mentioned\n"
            "- Use professional medical terminology\n"
            "- Output ONLY the single sentence, nothing else\n"
            "- Do NOT include any headers, labels, or extra text"
        )
        
        # Inject patient demographics if available
        demo_hint = ""
        if self._patient_info:
            parts = []
            if self._patient_info.get('age'): parts.append(f"Age: {self._patient_info['age']}")
            if self._patient_info.get('gender'): parts.append(f"Gender: {self._patient_info['gender']}")
            if parts:
                demo_hint = f"\n\nPATIENT DEMOGRAPHICS: {', '.join(parts)}."
        prompt = self._format_prompt_llama(system, f"Doctor-Patient Conversation:\n{transcript}{context_hint}{demo_hint}", [])

        inputs = self.tokenizer(prompt, return_tensors="pt").to(self.device)
        
        # Disable adapters so the Base Model correctly follows our strict extraction instructions
        if self.adapters_loaded and hasattr(self.model, "disable_adapter"):
            with self.model.disable_adapter(), torch.no_grad():
                outputs = self.model.generate(**inputs, max_new_tokens=100, temperature=0.1, repetition_penalty=1.1, top_p=0.9, do_sample=True)
        else:
            with torch.no_grad():
                outputs = self.model.generate(**inputs, max_new_tokens=100, temperature=0.1, repetition_penalty=1.1, top_p=0.9, do_sample=True)

        raw = self.tokenizer.decode(outputs[0][inputs.input_ids.shape[1]:], skip_special_tokens=True).strip()

        # Clean up: take only the first sentence if model over-generated
        first_sentence = re.split(r'(?<=[.!])\s', raw)[0].strip()
        if first_sentence and len(first_sentence) > 10:
            return first_sentence

        # Return raw if anything was generated, otherwise None
        return raw if raw and len(raw.strip()) > 5 else None

    def generate_summary(self) -> str:
        """Uses Base Model to generate a professional clinical summary, ensuring strict layout compliance."""
            
        transcript_lines = []
        for msg in self.conversation_history:
            if msg['role'] == 'system': continue
            role = 'patient' if msg['role'] == 'user' else 'doctor'
            transcript_lines.append(f"[{role}] {msg['content']}")
        transcript = "\n".join(transcript_lines)
        
        # Build a context hint from dialogue state for the model
        confirmed_symptoms = []
        denied_symptoms = []
        for key, val in self._dialogue_state.items():
            if key in ('duration', 'severity', 'aggravating_factors', 'relieving_factors', 
                       'medications', 'allergies', 'medical_history', 'pain_severity'):
                continue
            label = key.replace('_', ' ')
            if val is True:
                confirmed_symptoms.append(label)
            elif val == 'denied':
                denied_symptoms.append(label)
        
        context_hint = ""
        if confirmed_symptoms:
            context_hint += f"\n\nCONFIRMED symptoms from triage: {', '.join(confirmed_symptoms)}."
        if denied_symptoms:
            context_hint += f"\nDENIED symptoms: {', '.join(denied_symptoms)}."
        if self._symptom_details:
            details = [f"{k}: {v}" for k, v in self._symptom_details.items()]
            context_hint += f"\nAdditional details: {', '.join(details)}."
        
        system = (
            "You are a clinical documentation assistant. You MUST output a single, flowing clinical narrative paragraph.\n\n"
            "CRITICAL RULES:\n"
            "- Describe all present symptoms, onset, duration, character, severity, and current medications.\n"
            "- Include any pertinent negatives (symptoms the patient explicitly denied).\n"
            "- Do NOT include any headings like 'Present:' or 'Absent:'.\n"
            "- Do NOT use bullet points or lists.\n"
            "- Do NOT start with 'Patient reports:' as a list. Write a cohesive paragraph."
        )
        
        # Inject patient demographics if available
        demo_hint = ""
        if self._patient_info:
            parts = []
            if self._patient_info.get('age'): parts.append(f"Age: {self._patient_info['age']}")
            if self._patient_info.get('gender'): parts.append(f"Gender: {self._patient_info['gender']}")
            if parts:
                demo_hint = f"\n\nPATIENT DEMOGRAPHICS: {', '.join(parts)}."
            
            # Inject vital signs if available
            vitals = self._patient_info.get('vitals')
            if vitals and isinstance(vitals, dict):
                vitals_parts = []
                if vitals.get('bloodPressure'): vitals_parts.append(f"BP {vitals['bloodPressure']} mmHg")
                if vitals.get('heartRate'): vitals_parts.append(f"HR {vitals['heartRate']} bpm")
                if vitals.get('temperature'): vitals_parts.append(f"Temp {vitals['temperature']} °F")
                if vitals.get('bodyWeight'): vitals_parts.append(f"Weight {vitals['bodyWeight']} kg")
                if vitals_parts:
                    demo_hint += f"\nVITAL SIGNS: {', '.join(vitals_parts)}."
        prompt = self._format_prompt_llama(system, f"Doctor-Patient Conversation:\n{transcript}{context_hint}{demo_hint}", [])
        
        inputs = self.tokenizer(prompt, return_tensors="pt").to(self.device)
        
        # Try generation, retry with higher temperature if output is too short
        for attempt in range(2):
            temp = 0.15 + (attempt * 0.15)
            if self.adapters_loaded and hasattr(self.model, "disable_adapter"):
                with self.model.disable_adapter(), torch.no_grad():
                    outputs = self.model.generate(**inputs, max_new_tokens=800, temperature=temp, repetition_penalty=1.1, top_p=0.9, do_sample=True)
            else:
                with torch.no_grad():
                    outputs = self.model.generate(**inputs, max_new_tokens=800, temperature=temp, repetition_penalty=1.1, top_p=0.9, do_sample=True)
            
            raw = self.tokenizer.decode(outputs[0][inputs.input_ids.shape[1]:], skip_special_tokens=True).strip()
            
            if len(raw.split()) >= 30:
                return raw
        
        # Return raw if anything was generated, otherwise None
        return raw if raw and len(raw.strip()) > 5 else None

    def generate_soap(self) -> str:
        """Uses Base Model to generate a structured SOAP note in JSON format."""
            
        transcript_lines = []
        for msg in self.conversation_history:
            if msg['role'] == 'system': continue
            role = 'patient' if msg['role'] == 'user' else 'doctor'
            transcript_lines.append(f"[{role}] {msg['content']}")
        transcript = "\n".join(transcript_lines)
        
        # Build context hints from dialogue state
        confirmed = []
        denied = []
        for key, val in self._dialogue_state.items():
            if key in ('duration', 'severity', 'aggravating_factors', 'relieving_factors', 
                       'medications', 'allergies', 'medical_history', 'pain_severity'):
                continue
            label = key.replace('_', ' ')
            if val is True:
                confirmed.append(label)
            elif val == 'denied':
                denied.append(label)
        
        context_hint = ""
        if confirmed:
            context_hint += f"\n\nTRIAGE FINDINGS — Confirmed: {', '.join(confirmed)}."
        if denied:
            context_hint += f" Denied: {', '.join(denied)}."
        if self._symptom_details:
            details = [f"{k}: {v}" for k, v in self._symptom_details.items()]
            context_hint += f"\nDetails: {', '.join(details)}."
        
        system = (
            "You are an AI clinical scribe. Analyze the doctor-patient conversation below and generate a professional SOAP note following NLM (National Library of Medicine) documentation standards.\n"
            "You MUST output ONLY valid JSON with NO markdown, NO backticks, NO explanatory text.\n\n"
            "CRITICAL FORMAT RULE: Every value MUST be a plain text string. NEVER use nested objects, arrays, or lists as values.\n"
            "The JSON MUST have exactly these four keys:\n"
            "{\n"
            '  "Subjective": "plain text string",\n'
            '  "Objective": "plain text string",\n'
            '  "Assessment": "plain text string",\n'
            '  "Plan": "plain text string"\n'
            "}\n\n"
            "ABSOLUTE RULE: You must ONLY use information that the patient explicitly stated in the conversation. Do NOT add, infer, or fabricate ANY symptoms, timelines, durations, or findings that were not directly said by the patient. If the patient did not specify something, either omit it or write 'not specified'.\n\n"
            "SECTION INSTRUCTIONS:\n\n"
            "SUBJECTIVE (Patient's reported experience):\n"
            "- Write a cohesive HPI (History of Present Illness) narrative paragraph using ONLY the OLDCARTS elements the patient actually provided: Onset, Location, Duration, Characterization, Aggravating/Alleviating factors, Radiation, Temporal factors, Severity.\n"
            "- Omit any OLDCARTS element the patient did not mention. Do NOT guess or fill in missing elements.\n"
            "- Include pertinent negatives ONLY for symptoms the patient was specifically asked about and explicitly denied in the conversation.\n"
            "- Include past medical history, medications, allergies ONLY if the patient mentioned them.\n"
            "- Do NOT put demographics (age, gender) here — those go in Objective.\n"
            "- Format: A narrative paragraph starting with 'Patient presents with [chief complaint]...' followed by all relevant details the patient provided.\n\n"
            "OBJECTIVE (Clinician's observations and measurements):\n"
            "- Line 1: Patient demographics (age, gender, blood group if available).\n"
            "- Line 2: Vital signs if provided. Write 'No vital signs provided.' if none were given.\n"
            "- Remaining lines: Document observable/functional findings reported during the triage conversation that a clinician could verify in person (e.g., swelling, redness, limited movement, discharge, bleeding, warmth). Only include findings the patient actually reported.\n"
            "- Last line: 'Physical examination pending in-person visit.'\n"
            "- Use \\n to separate each line.\n\n"
            "ASSESSMENT (Clinical evaluation — NLM standard):\n"
            "- List 3-4 differential diagnoses ranked from most likely to least likely.\n"
            "- Each diagnosis must be a recognized, standard medical diagnosis.\n"
            "- For each, provide a brief clinical rationale explaining WHY the patient's specific symptoms support this diagnosis. Reference the actual symptoms from the conversation.\n"
            "- Think comprehensively about ALL clinically relevant differentials for the symptom pattern before finalizing your list.\n"
            "- After the differential list, add a 'Pertinent Negatives' line listing ONLY symptoms the patient was asked about and explicitly denied during the conversation. Do NOT list pertinent negatives for symptoms that were never discussed.\n"
            "- Use \\n to separate each diagnosis and the pertinent negatives line.\n\n"
            "PLAN (Actionable next steps — organized by category):\n"
            "- Diagnostics: ONLY list tests, exams, labs, or imaging. No treatments here.\n"
            "- Treatment: Medications with standard dosing (drug name, dose, route, frequency, duration). Initial management strategies.\n"
            "- Patient Instructions: Activity modifications, warning signs to watch for, when to seek emergency care.\n"
            "- Follow-up: Timeline for reassessment. Include specialist referrals appropriate for the chief complaint.\n"
            "- Use \\n to separate each category.\n\n"
            "CLINICAL ACCURACY RULES:\n"
            "- NEVER fabricate data. Every fact in the SOAP note must be traceable to something the patient said.\n"
            "- If the patient did not specify a duration, do NOT invent one. Write 'unspecified duration' or omit.\n"
            "- Pertinent negatives must only include symptoms the patient was ASKED about and DENIED. Do not invent pertinent negatives for symptoms never discussed.\n"
            "- Never list the chief complaint system as a pertinent negative (e.g., never write 'Denied: tooth pain' when the chief complaint is a toothache).\n"
            "- All differential diagnoses must use standard medical terminology.\n"
            "- Medication dosing must follow standard clinical guidelines.\n"
            "- Diagnostics must stay in Diagnostics. Treatments must stay in Treatment.\n\n"
            "FORMAT RULES:\n"
            "- Output MUST be valid JSON starting with '{' and ending with '}'.\n"
            "- ALL four values MUST be plain text strings. NEVER use JSON arrays [] or nested objects {} as values.\n"
            "- Use \\n within strings to separate lines/items.\n"
            "- Every recommendation must be specific to THIS patient's symptoms.\n"
            "- Do NOT include any text before or after the JSON object."
        )
        
        # Inject patient demographics and vitals as structured data for the model
        demo_hint = ""
        if self._patient_info:
            parts = []
            if self._patient_info.get('age'): parts.append(f"Age: {self._patient_info['age']} years")
            if self._patient_info.get('gender'): parts.append(f"Gender: {self._patient_info['gender']}")
            if self._patient_info.get('bloodGroup'): parts.append(f"Blood Group: {self._patient_info['bloodGroup']}")
            if parts:
                demo_hint = f"\n\nPATIENT DEMOGRAPHICS: {', '.join(parts)}. Place these in the Objective section, NOT in Subjective."
            
            # Inject vital signs if available
            vitals = self._patient_info.get('vitals')
            if vitals and isinstance(vitals, dict):
                vitals_parts = []
                if vitals.get('bloodPressure'): vitals_parts.append(f"BP: {vitals['bloodPressure']} mmHg")
                if vitals.get('heartRate'): vitals_parts.append(f"HR: {vitals['heartRate']} bpm")
                if vitals.get('temperature'): vitals_parts.append(f"Temp: {vitals['temperature']} °F")
                if vitals.get('bodyWeight'): vitals_parts.append(f"Weight: {vitals['bodyWeight']} kg")
                if vitals_parts:
                    demo_hint += f"\n\nPATIENT-REPORTED VITAL SIGNS: {', '.join(vitals_parts)}. These MUST appear in the Objective section under vital signs."
        
        prompt = self._format_prompt_llama(system, f"Doctor-Patient Conversation:\n{transcript}{context_hint}{demo_hint}", [])
        
        inputs = self.tokenizer(prompt, return_tensors="pt").to(self.device)
        
        # Try generation with retry on JSON parse failure
        for attempt in range(2):
            temp = 0.15 + (attempt * 0.15)
            if self.adapters_loaded and hasattr(self.model, "disable_adapter"):
                with self.model.disable_adapter(), torch.no_grad():
                    outputs = self.model.generate(**inputs, max_new_tokens=1024, temperature=temp, repetition_penalty=1.1, top_p=0.9, do_sample=True)
            else:
                with torch.no_grad():
                    outputs = self.model.generate(**inputs, max_new_tokens=1024, temperature=temp, repetition_penalty=1.1, top_p=0.9, do_sample=True)
            
            raw = self.tokenizer.decode(outputs[0][inputs.input_ids.shape[1]:], skip_special_tokens=True).strip()
            
            # Heuristic to fix cut-off JSON
            if raw.startswith('{') and not raw.endswith('}'):
                if raw.count('"') % 2 != 0:
                    raw += '"'
                if raw.rfind('[') > raw.rfind(']'):
                    raw += ']'
                raw += '\n}'
            
            # Validate JSON output
            try:
                json_match = re.search(r'\{.*\}', raw, re.DOTALL)
                if json_match:
                    parsed = json.loads(json_match.group(0))
                    # Verify all 4 keys exist
                    for k in ['Subjective', 'Objective', 'Assessment', 'Plan']:
                        if k not in parsed:
                            raise KeyError(f"Missing key: {k}")
                    
                    # Safety net: flatten any non-string values into clean text
                    for k in ['Subjective', 'Objective', 'Assessment', 'Plan']:
                        val = parsed[k]
                        if isinstance(val, str):
                            continue
                        elif isinstance(val, list):
                            # Convert list of items into newline-separated text
                            lines = []
                            for item in val:
                                if isinstance(item, str):
                                    lines.append(item)
                                elif isinstance(item, dict):
                                    parts = [f"{dk}: {dv}" for dk, dv in item.items() if dv is not None and dv != '']
                                    lines.append(' — '.join(parts))
                                else:
                                    lines.append(str(item))
                            parsed[k] = '\n'.join(lines)
                        elif isinstance(val, dict):
                            lines = []
                            for dk, dv in val.items():
                                if dv is None or dv == '':
                                    continue
                                if isinstance(dv, list):
                                    dv = '; '.join(str(i) for i in dv)
                                elif isinstance(dv, dict):
                                    dv = ', '.join(f"{sk}: {sv}" for sk, sv in dv.items() if sv)
                                lines.append(f"{dk}: {dv}")
                            parsed[k] = '\n'.join(lines)
                        else:
                            parsed[k] = str(val)
                    
                    return json.dumps(parsed)  # Return clean, flattened JSON
            except (json.JSONDecodeError, KeyError) as e:
                logger.warning(f"SOAP JSON validation failed on attempt {attempt+1} ({e}), retrying...")
                continue
        
        # All attempts failed — return None so frontend shows proper unavailable state
        logger.warning(f"SOAP: All attempts failed. Returning None.")
        return None

if __name__ == "__main__":
    engine = LlamaInferenceEngine()
    print("Chat started. Type 'quit' to end and generate summary/SOAP.")
    while True:
        user_in = input("Patient: ")
        if user_in.lower() in ['quit', 'exit']:
            print("\n--- Generating Scribe Output ---")
            print("SUMMARY:\n", engine.generate_summary())
            print("\nSOAP:\n", engine.generate_soap())
            break
        print("AI:", engine.generate_response(user_in))
