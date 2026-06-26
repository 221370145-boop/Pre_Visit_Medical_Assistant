// Screens/ScreenWrapper.js
// Reusable wrapper for smooth entry animations and responsive layout
import { useEffect, useRef } from 'react';
import { Animated, StyleSheet, useWindowDimensions, View } from 'react-native';

const MAX_CONTENT_WIDTH = 600;

export default function ScreenWrapper({ children, style, fullWidth = false, noPadding = false }) {
    const fadeAnim = useRef(new Animated.Value(0)).current;
    const slideAnim = useRef(new Animated.Value(18)).current;
    const { width } = useWindowDimensions();
    const isMobile = width < 768;

    useEffect(() => {
        Animated.parallel([
            Animated.timing(fadeAnim, {
                toValue: 1,
                duration: 350,
                useNativeDriver: true,
            }),
            Animated.timing(slideAnim, {
                toValue: 0,
                duration: 350,
                useNativeDriver: true,
            }),
        ]).start();
    }, []);

    return (
        <View style={[styles.outer, style]}>
            <Animated.View
                style={[
                    styles.inner,
                    !fullWidth && !isMobile && { maxWidth: MAX_CONTENT_WIDTH, alignSelf: 'center', width: '100%' },
                    !noPadding && isMobile && { paddingHorizontal: 0 },
                    { opacity: fadeAnim, transform: [{ translateY: slideAnim }] },
                ]}
            >
                {children}
            </Animated.View>
        </View>
    );
}

const styles = StyleSheet.create({
    outer: {
        flex: 1,
    },
    inner: {
        flex: 1,
    },
});
