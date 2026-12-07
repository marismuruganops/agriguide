import pandas as pd
from sklearn.ensemble import RandomForestClassifier
import pickle

# 1. Create a simple Mock Dataset 
# (In the real final version, you will load 'Crop_recommendation.csv' from Kaggle)
data = {
    'N': [90, 85, 40, 80, 20, 120, 50, 30, 100, 60],
    'P': [42, 58, 35, 45, 30, 50, 40, 20, 55, 35],
    'K': [43, 41, 40, 50, 35, 45, 42, 30, 48, 38],
    'temperature': [20.8, 22.1, 25.0, 26.5, 30.0, 19.0, 24.5, 28.0, 21.0, 27.0],
    'humidity': [82.0, 80.5, 75.0, 70.0, 65.0, 85.0, 78.0, 60.0, 83.0, 68.0],
    'ph': [6.5, 7.0, 6.0, 6.8, 7.5, 6.2, 6.5, 7.2, 6.4, 6.9],
    'rainfall': [202.9, 210.0, 150.0, 120.0, 80.0, 220.0, 180.0, 90.0, 205.0, 110.0],
    'label': ['rice', 'rice', 'maize', 'cotton', 'maize', 'rice', 'maize', 'cotton', 'rice', 'cotton']
}

df = pd.DataFrame(data)

# 2. Split Features and Target
X = df[['N', 'P', 'K', 'temperature', 'humidity', 'ph', 'rainfall']]
y = df['label']

# 3. Train the Model
model = RandomForestClassifier(n_estimators=10, random_state=42)
model.fit(X, y)

# 4. Save the model to a file
with open('crop_model.pkl', 'wb') as file:
    pickle.dump(model, file)

print("Model trained and saved as 'crop_model.pkl'!")