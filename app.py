import os
# Hide TensorFlow warnings to keep the terminal clean
os.environ['TF_CPP_MIN_LOG_LEVEL'] = '3' 
os.environ['TF_ENABLE_ONEDNN_OPTS'] = '0'

from flask import Flask, request, jsonify
from flask_cors import CORS
import pickle
import requests
from datetime import date, timedelta
import numpy as np
import cv2
from tensorflow.keras.models import load_model

app = Flask(__name__)
CORS(app)

# 1. Load the Crop Recommendation Model
with open('crop_model.pkl', 'rb') as file:
    crop_model = pickle.load(file)

# 2. Setup the Soil Image AI Model
soil_model = None # We will load this only when needed to save startup time
soil_classes = ['Clay', 'Sandy', 'Loamy'] 

def get_soil_model():
    global soil_model
    if soil_model is None:
        print("Loading Soil AI Model into memory...")
        soil_model = load_model('soil_model.h5')
    return soil_model

# --- WEATHER FUNCTION ---
def get_combined_weather(lat, lon):
    try:
        end_hist = date.today() - timedelta(days=1)
        start_hist = end_hist - timedelta(days=30)
        
        hist_url = f"https://archive-api.open-meteo.com/v1/archive?latitude={lat}&longitude={lon}&start_date={start_hist}&end_date={end_hist}&daily=precipitation_sum,temperature_2m_mean&timezone=auto"
        hist_res = requests.get(hist_url).json()
        
        hist_temps = [t for t in hist_res['daily']['temperature_2m_mean'] if t is not None]
        hist_rains = [r for r in hist_res['daily']['precipitation_sum'] if r is not None]
        
        avg_hist_temp = sum(hist_temps) / len(hist_temps) if hist_temps else 25.0
        total_hist_rain = sum(hist_rains) if hist_rains else 0.0

        forecast_url = f"https://api.open-meteo.com/v1/forecast?latitude={lat}&longitude={lon}&daily=precipitation_sum,temperature_2m_mean&forecast_days=7&timezone=auto"
        forecast_res = requests.get(forecast_url).json()
        
        fore_temps = [t for t in forecast_res['daily']['temperature_2m_mean'] if t is not None]
        fore_rains = [r for r in forecast_res['daily']['precipitation_sum'] if r is not None]
        
        avg_fore_temp = sum(fore_temps) / len(fore_temps) if fore_temps else 25.0
        total_fore_rain = sum(fore_rains) if fore_rains else 0.0

        return {
            'temperature': round((avg_hist_temp + avg_fore_temp) / 2, 1),
            'rainfall': round(total_hist_rain, 1),
            'forecast_rain_next_7d': round(total_fore_rain, 1),
            'historical_rain_last_30d': round(total_hist_rain, 1)
        }
    except Exception as e:
        print(f"Weather API Error: {e}")
        return {'temperature': 25.0, 'rainfall': 100.0, 'forecast_rain_next_7d': 0.0, 'historical_rain_last_30d': 0.0}

# --- 1. CROP RECOMMENDATION ROUTE ---
@app.route('/predict', methods=['POST'])
def predict():
    try:
        data = request.get_json()
        soil = data.get('soil', 'loamy')
        lat = data.get('lat')
        lon = data.get('lon')
        
        weather = get_combined_weather(lat, lon) if lat and lon else {'temperature': 25.0, 'rainfall': 100.0, 'forecast_rain_next_7d': 0.0, 'historical_rain_last_30d': 0.0}
        
        # Map Soil to N, P, K, pH
        if soil == 'clay':
            n, p, k, ph = 80, 40, 50, 6.8
        elif soil == 'sandy':
            n, p, k, ph = 30, 30, 30, 6.0
        else:
            n, p, k, ph = 90, 50, 40, 6.5

        features = [n, p, k, weather['temperature'], 80, ph, weather['rainfall']]
        prediction = crop_model.predict([features])
        
        return jsonify({
            'status': 'success',
            'recommended_crop': prediction[0],
            'weather_used': weather 
        })
    except Exception as e:
        return jsonify({'status': 'error', 'message': str(e)})

# --- 2. SOIL IMAGE CLASSIFICATION ROUTE ---
@app.route('/analyze-soil', methods=['POST'])
def analyze_soil():
    try:
        if 'image' not in request.files:
            return jsonify({'status': 'error', 'message': 'No image uploaded'})
            
        file = request.files['image']
        
        # Read the file directly into memory (Fixes the Windows crash bug)
        file_bytes = np.frombuffer(file.read(), np.uint8)
        img = cv2.imdecode(file_bytes, cv2.IMREAD_COLOR)
        
        if img is None:
            return jsonify({'status': 'error', 'message': 'Invalid image format'})
            
        # Preprocess for the CNN
        img = cv2.resize(img, (64, 64)) 
        img = img / 255.0 
        img = np.expand_dims(img, axis=0) 
        
        # Load model and predict
        model = get_soil_model()
        prediction = model.predict(img)
        class_index = np.argmax(prediction)
        soil_type = soil_classes[class_index]
        confidence = float(np.max(prediction)) * 100
        
        print(f"AI SUCCESS: Detected {soil_type} ({confidence:.2f}%)")
        
        return jsonify({
            'status': 'success',
            'soil_type': soil_type,
            'confidence': round(confidence, 2)
        })
        
    except Exception as e:
        print(f"AI ERROR: {str(e)}")
        return jsonify({'status': 'error', 'message': str(e)})

if __name__ == '__main__':
    app.run(debug=True, port=5000)