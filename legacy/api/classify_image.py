#!/usr/bin/env python3
"""
AI Waste Classification Service
Runs TensorFlow Lite model to classify waste images
Usage: python classify_image.py <image_path>
"""

import sys
import os
import time
import json
import numpy as np
from PIL import Image

# Try to import TensorFlow Lite
try:
    import tflite_runtime.interpreter as tflite
except ImportError:
    try:
        import tensorflow as tf
        tflite = tf.lite
    except ImportError:
        print("ERROR: TensorFlow Lite not installed")
        print("Install with: pip install tflite-runtime")
        sys.exit(1)

# Configuration
MODEL_PATH = os.path.join(os.path.dirname(__file__), "../converted_tflite/model_unquant.tflite")
LABELS_PATH = os.path.join(os.path.dirname(__file__), "../converted_tflite/labels.txt")
IMAGE_SIZE = (224, 224)

def load_labels():
    """Load labels from labels.txt file"""
    labels = []
    try:
        with open(LABELS_PATH, 'r') as f:
            for line in f:
                # Handle format: "0 Paper" or "Paper"
                parts = line.strip().split()
                if len(parts) == 2:
                    labels.append(parts[1])
                else:
                    labels.append(parts[0])
        # Fix the typo "Biodegrable" to "Biodegradable"
        labels = [label.replace('Biodegrable', 'Biodegradable') for label in labels]
        return labels
    except Exception as e:
        print(f"Error loading labels: {e}")
        return ["Paper", "Plastic", "Biodegradable"]

def load_model():
    """Load TFLite model"""
    try:
        interpreter = tflite.Interpreter(model_path=MODEL_PATH)
        interpreter.allocate_tensors()
        return interpreter
    except Exception as e:
        print(f"Error loading model: {e}")
        return None

def preprocess_image(image_path):
    """Load and preprocess image for model"""
    try:
        img = Image.open(image_path).convert('RGB')
        img = img.resize(IMAGE_SIZE)
        img_array = np.array(img, dtype=np.float32) / 255.0
        img_array = np.expand_dims(img_array, axis=0)
        return img_array
    except Exception as e:
        print(f"Error preprocessing image: {e}")
        return None

def classify_image(interpreter, labels, image_path):
    """Classify image using TFLite model"""
    input_details = interpreter.get_input_details()
    output_details = interpreter.get_output_details()
    
    # Preprocess image
    input_data = preprocess_image(image_path)
    if input_data is None:
        return None
    
    # Set input tensor
    interpreter.set_tensor(input_details[0]['index'], input_data)
    
    # Run inference
    interpreter.invoke()
    
    # Get output
    output_data = interpreter.get_tensor(output_details[0]['index'])
    predictions = output_data[0]
    
    # Get top prediction
    top_idx = np.argmax(predictions)
    confidence = float(predictions[top_idx]) * 100
    
    # If confidence is too low, return unidentified
    if confidence < 50:
        return {
            'waste_type': 'Unidentified',
            'confidence': confidence,
            'all_predictions': {labels[i]: float(predictions[i]) * 100 for i in range(len(labels))},
            'unidentified': True
        }
    
    return {
        'waste_type': labels[top_idx],
        'confidence': confidence,
        'all_predictions': {labels[i]: float(predictions[i]) * 100 for i in range(len(labels))},
        'unidentified': False
    }

if __name__ == "__main__":
    if len(sys.argv) < 2:
        print("Usage: python classify_image.py <image_path>")
        sys.exit(1)
    
    image_path = sys.argv[1]
    
    if not os.path.exists(image_path):
        print(f"ERROR: Image not found: {image_path}")
        sys.exit(1)
    
    # Load labels
    labels = load_labels()
    print(f"Loaded labels: {labels}")
    
    # Try to load and use model
    interpreter = load_model()
    
    if interpreter:
        result = classify_image(interpreter, labels, image_path)
        if result:
            print(json.dumps(result, indent=2))
        else:
            print("ERROR: Classification failed")
            sys.exit(1)
    else:
        print("ERROR: Could not load TFLite model")
        sys.exit(1)
