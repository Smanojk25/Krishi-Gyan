# Plant Disease Dataset (PlantVillage)

This project is designed to be trained on the **PlantVillage Dataset**, which is a standard open-access dataset for plant disease classification.

## Dataset Overview
- **Source**: [PlantVillage (Kaggle)](https://www.kaggle.com/datasets/emmarex/plantdisease)
- **Total Images**: ~54,305 images
- **Classes**: 38 distinct categories (Crop-Disease pairs)
- **Format**: RGB Images, resized to 224x224 for ResNet50

## Directory Structure
For training, the dataset should be organized as follows:

```
dataset/
├── train/
│   ├── Apple___Apple_scab/
│   │   ├── image_001.jpg
│   │   └── ...
│   ├── Apple___Black_rot/
│   └── ... (all 38 classes)
└── val/
    ├── Apple___Apple_scab/
    └── ...
```

## Preprocessing
- **Resizing**: All images are resized to 224x224 pixels.
- **Normalization**: Pixel values are scaled to [-1, 1] using ResNet50 preprocessing.
- **Augmentation**: Random rotation, zoom, and horizontal flips are applied during training to improve robustness.

## Classes
The model supports the following 38 classes:
(See classes.txt for full list)
