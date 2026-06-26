#!/usr/bin/env python3
import os
import torch
from dataclasses import dataclass, field
from typing import List, Optional

# Get the absolute path to the 'backend' directory dynamically
BACKEND_DIR = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))

@dataclass
class BaseModelConfig:
    # NOTE: The base model (15GB) is not included in the submission folder. 
    # This path must point to where Llama-3-8B is stored on the local machine.
    model_name: str = "/home/pvm-assitant/Downloads/jutt111/Project/M3 PROJECT/Llama-3-8B"
    use_4bit: bool = True
    bnb_4bit_compute_dtype: str = "bfloat16"
    bnb_4bit_quant_type: str = "nf4"
    use_double_quant: bool = True
    device_map: str = "auto"
    trust_remote_code: bool = True
    torch_dtype: str = "bfloat16"

    def get_compute_dtype(self):
        return torch.bfloat16

@dataclass
class AdapterConfig:
    r: int = 32
    lora_alpha: int = 16
    lora_dropout: float = 0.05
    target_modules: List[str] = field(default_factory=lambda: ["q_proj", "k_proj", "v_proj", "o_proj"])
    bias: str = "none"
    task_type: str = "CAUSAL_LM"

@dataclass
class TrainingConfig:
    output_dir: str = ""
    num_epochs: int = 3
    batch_size: int = 1
    gradient_accumulation_steps: int = 16
    max_seq_length: int = 2048
    learning_rate: float = 5e-5
    weight_decay: float = 0.01
    warmup_ratio: float = 0.05
    max_grad_norm: float = 1.0
    lr_scheduler_type: str = "cosine"
    optim: str = "paged_adamw_32bit"
    gradient_checkpointing: bool = True
    bf16: bool = True
    tf32: bool = True
    logging_steps: int = 10
    save_strategy: str = "epoch"
    eval_strategy: str = "epoch"
    early_stopping_patience: int = 3
    early_stopping_threshold: float = 0.005
    load_best_model_at_end: bool = True
    metric_for_best_model: str = "eval_loss"

@dataclass
class DatasetPaths:
    base_dir: str = ""
    medquad_path: str = ""
    medical_data: str = ""
    empathetic_train: str = ""
    summary_data: str = ""
    soap_data: str = ""

@dataclass
class LlamaConfig:
    base_model: BaseModelConfig = field(default_factory=BaseModelConfig)
    adapter: AdapterConfig = field(default_factory=AdapterConfig)
    
    # Dynamically load adapters from the current backend/adapters folder
    medical_training: TrainingConfig = field(default_factory=lambda: TrainingConfig(
        output_dir=os.path.join(BACKEND_DIR, "adapters", "medical"),
        max_seq_length=2048,
    ))
    empathy_training: TrainingConfig = field(default_factory=lambda: TrainingConfig(
        output_dir=os.path.join(BACKEND_DIR, "adapters", "empathy"),
        max_seq_length=512,
    ))
    summary_training: TrainingConfig = field(default_factory=lambda: TrainingConfig(
        output_dir=os.path.join(BACKEND_DIR, "adapters", "summary"),
        max_seq_length=2048,
    ))
    soap_training: TrainingConfig = field(default_factory=lambda: TrainingConfig(
        output_dir=os.path.join(BACKEND_DIR, "adapters", "soap"),
        max_seq_length=2048,
    ))
    datasets: DatasetPaths = field(default_factory=DatasetPaths)

def get_config() -> LlamaConfig:
    return LlamaConfig()

PROMPT_TEMPLATES = {
    "llama3_instruct": "<|begin_of_text|><|start_header_id|>system<|end_header_id|>\n\n{system_prompt}<|eot_id|><|start_header_id|>user<|end_header_id|>\n\n{user_input}<|eot_id|><|start_header_id|>assistant<|end_header_id|>\n\n{assistant_response}<|eot_id|>"
}


