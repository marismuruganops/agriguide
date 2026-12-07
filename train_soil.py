import tensorflow as tf
from tensorflow.keras import layers, models
import numpy as np
import pickle

print("Building the Soil CNN Model...")

# 1. Create a simple CNN Model
model = models.Sequential([
    layers.Conv2D(32, (3, 3), activation='relu', input_shape=(64, 64, 3)),
    layers.MaxPooling2D((2, 2)),
    layers.Conv2D(64, (3, 3), activation='relu'),
    layers.MaxPooling2D((2, 2)),
    layers.Flatten(),
    layers.Dense(64, activation='relu'),
    layers.Dense(3, activation='softmax') # 3 classes: Clay, Sandy, Loamy
])

model.compile(optimizer='adam',
              loss='sparse_categorical_crossentropy',
              metrics=['accuracy'])

# 2. Generate Mock Image Data (To simulate having images)
# Class 0: Clay (Reddish), Class 1: Sandy (Yellowish), Class 2: Loamy (Dark Brown)
num_samples = 150
X_train = np.random.rand(num_samples, 64, 64, 3)
y_train = np.random.randint(0, 3, num_samples)

# Tint the images based on their class so the AI learns the difference
for i in range(num_samples):
    if y_train[i] == 0: # Clay
        X_train[i, :, :, 0] = 0.8 # High Red
    elif y_train[i] == 1: # Sandy
        X_train[i, :, :, 0] = 0.8 # High Red
        X_train[i, :, :, 1] = 0.8 # High Green (Makes Yellow)
    else: # Loamy
        X_train[i, :, :, :] = X_train[i, :, :, :] * 0.3 # Dark

print("Training the Soil AI...")
# 3. Train the model
model.fit(X_train, y_train, epochs=5, batch_size=32)

# 4. Save the model
model.save('soil_model.h5')
print("Success! Model saved as 'soil_model.h5'")