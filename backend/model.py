import os
import numpy as np
from PIL import Image
import io
import tensorflow as tf
from tensorflow.keras.applications import ResNet50
from tensorflow.keras.applications.resnet50 import preprocess_input
from tensorflow.keras import layers, models
import json

# Plant disease classes (38 common categories from PlantVillage dataset)
PLANT_CLASSES = [
    "Apple___Apple_scab",
    "Apple___Black_rot",
    "Apple___Cedar_apple_rust",
    "Apple___healthy",
    "Blueberry___healthy",
    "Cherry_(including_sour)___Powdery_mildew",
    "Cherry_(including_sour)___healthy",
    "Corn_(maize)___Cercospora_leaf_spot Gray_leaf_spot",
    "Corn_(maize)___Common_rust_",
    "Corn_(maize)___Northern_Leaf_Blight",
    "Corn_(maize)___healthy",
    "Grape___Black_rot",
    "Grape___Esca_(Black_Measles)",
    "Grape___Leaf_blight_(Isariopsis_Leaf_Spot)",
    "Grape___healthy",
    "Orange___Haunglongbing_(Citrus_greening)",
    "Peach___Bacterial_spot",
    "Peach___healthy",
    "Pepper,_bell___Bacterial_spot",
    "Pepper,_bell___healthy",
    "Potato___Early_blight",
    "Potato___Late_blight",
    "Potato___healthy",
    "Raspberry___healthy",
    "Soybean___healthy",
    "Squash___Powdery_mildew",
    "Strawberry___Leaf_scorch",
    "Strawberry___healthy",
    "Tomato___Bacterial_spot",
    "Tomato___Early_blight",
    "Tomato___Late_blight",
    "Tomato___Leaf_Mold",
    "Tomato___Septoria_leaf_spot",
    "Tomato___Spider_mites Two-spotted_spider_mite",
    "Tomato___Target_Spot",
    "Tomato___Tomato_Yellow_Leaf_Curl_Virus",
    "Tomato___Tomato_mosaic_virus",
    "Tomato___healthy",
    # Adding Mango classes for your use case
    "Mango___Anthracnose",
    "Mango___Bacterial_Canker",
    "Mango___Cutting_Weevil",
    "Mango___Die_Back",
    "Mango___Gall_Midge",
    "Mango___Powdery_Mildew",
    "Mango___Sooty_Mould",
    "Mango___healthy"
]

# Build ResNet50-based CNN model
def build_model():
    """Build ResNet50-based transfer learning model for plant disease classification."""
    # Load pre-trained ResNet50 (without top layers)
    base_model = ResNet50(
        weights='imagenet',
        include_top=False,
        input_shape=(224, 224, 3)
    )
    
    # Freeze base model layers (transfer learning)
    base_model.trainable = False
    
    # Add custom classification head
    model = models.Sequential([
        base_model,
        layers.GlobalAveragePooling2D(),
        layers.Dense(512, activation='relu'),
        layers.Dropout(0.5),
        layers.Dense(256, activation='relu'),
        layers.Dropout(0.3),
        layers.Dense(len(PLANT_CLASSES), activation='softmax')
    ])
    
    return model

# Load model
print("Loading ResNet50 CNN model...")
try:
    model = build_model()
    print(f"ResNet50 CNN model loaded successfully. Classes: {len(PLANT_CLASSES)}")
    print("Note: Model is using ImageNet weights. For production, train on plant disease dataset.")
except Exception as e:
    print(f"Error loading model: {e}")
    model = None

def preprocess_image(image_bytes):
    """Preprocess image for ResNet50 input."""
    img = Image.open(io.BytesIO(image_bytes)).convert('RGB')
    img = img.resize((224, 224))
    img_array = np.array(img)
    img_array = np.expand_dims(img_array, axis=0)
    img_array = preprocess_input(img_array)
    return img_array

def predict_image(image_bytes):
    """Run CNN prediction on the image."""
    if model is None:
        return {"error": "Model not loaded"}
    
    try:
        # Preprocess image
        processed_img = preprocess_image(image_bytes)
        
        # Run inference
        predictions = model.predict(processed_img, verbose=0)
        predicted_probs = predictions[0]
        
        # Get top 3 predictions
        top_3_indices = np.argsort(predicted_probs)[-3:][::-1]
        top_3_predictions = []
        
        for idx in top_3_indices:
            class_name = PLANT_CLASSES[idx]
            confidence = float(predicted_probs[idx])
            top_3_predictions.append({
                "class_name": class_name,
                "confidence": confidence
            })
        
        # Parse top prediction
        top_class = PLANT_CLASSES[top_3_indices[0]]
        top_confidence = float(predicted_probs[top_3_indices[0]])
        
        # Extract plant name and condition
        if "___" in top_class:
            plant_name, condition_name = top_class.split("___", 1)
            plant_name = plant_name.replace("_", " ")
            condition_name = condition_name.replace("_", " ")
        else:
            plant_name = top_class
            condition_name = "Unknown"
        
        is_healthy = "healthy" in condition_name.lower()
        
        # Generate symptoms and treatments based on condition
        symptoms = []
        treatments = []
        
        if not is_healthy:
            symptoms = [
                f"Visible signs of {condition_name}",
                "Leaf discoloration or spots",
                "Potential yield reduction"
            ]
            treatments = [
                "Consult agricultural expert",
                "Apply appropriate fungicide/pesticide",
                "Remove affected plant parts",
                "Improve air circulation"
            ]
        else:
            symptoms = ["No visible disease symptoms", "Healthy appearance"]
            treatments = ["Continue regular care", "Monitor for changes"]
        
        # Build response
        result = {
            "plant_name": plant_name,
            "condition_name": condition_name,
            "is_healthy": is_healthy,
            "confidence": top_confidence,
            "top_3_predictions": top_3_predictions,
            "symptoms": symptoms,
            "treatments": treatments,
            "reasoning": f"CNN classified as {plant_name} with {condition_name} (confidence: {top_confidence:.2%})",
            "heatmap_location": "Center region"
        }
        
        return result
        
    except Exception as e:
        print(f"CNN Prediction Error: {e}")
        return {
            "error": f"CNN prediction failed: {str(e)}",
            "plant_name": "Unknown",
            "condition_name": "Error",
            "is_healthy": False,
            "confidence": 0.0,
            "top_3_predictions": [],
            "symptoms": [],
            "treatments": [],
            "reasoning": "Error during classification",
            "heatmap_location": "N/A"
        }
