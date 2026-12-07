// 1. Initialize the Map
const map = L.map('map').setView([11.1271, 78.6569], 7);

L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
    attribution: '© OpenStreetMap contributors'
}).addTo(map);

// 2. Language Toggle Logic
const btnEn = document.getElementById('btn-en');
const btnTa = document.getElementById('btn-ta');
let currentLang = 'en';

function switchLanguage(lang) {
    currentLang = lang;
    if (lang === 'en') {
        btnEn.classList.add('active'); btnTa.classList.remove('active');
        document.documentElement.lang = 'en';
    } else {
        btnTa.classList.add('active'); btnEn.classList.remove('active');
        document.documentElement.lang = 'ta';
    }
    document.querySelectorAll('[data-i18n]').forEach(element => {
        const key = element.getAttribute('data-i18n');
        if (translations[lang][key]) element.textContent = translations[lang][key];
    });
}

btnEn.addEventListener('click', () => switchLanguage('en'));
btnTa.addEventListener('click', () => switchLanguage('ta'));


// ==========================================
// 3. REAL-WORLD WEATHER & ML RECOMMENDATION
// ==========================================
const btnRecommend = document.getElementById('btn-get-recommendation');
const recommendationResult = document.getElementById('recommendation-result');
const cropList = document.getElementById('crop-list');

btnRecommend.addEventListener('click', async () => {
    if (!currentDrawnLayer) {
        alert(currentLang === 'en' 
            ? "Please draw your field on the map first so we can fetch weather data!" 
            : "வானிலை தரவைப் பெற முதலில் வரைபடத்தில் உங்கள் நிலத்தை வரையவும்!");
        return;
    }

    const center = currentDrawnLayer.getBounds().getCenter();
    const lat = center.lat;
    const lon = center.lng;

    const soilType = document.getElementById('soil').value;
    const seasonType = document.getElementById('season').value;
    
    const originalText = btnRecommend.innerHTML;
    btnRecommend.innerHTML = currentLang === 'en' ? "Fetching Weather & Analyzing..." : "வானிலை பெறுகிறது...";
    btnRecommend.disabled = true;

    try {
        const response = await fetch('http://127.0.0.1:5000/predict', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ 
                soil: soilType, 
                season: seasonType,
                lat: lat,
                lon: lon
            })
        });
        const data = await response.json();
        
        if (data.status === 'success') {
            recommendationResult.classList.remove('hidden');
            
            cropList.innerHTML = `
                <li style="font-size: 1.2em; margin-bottom: 10px;"><strong>${data.recommended_crop.toUpperCase()}</strong></li>
                <li style="font-size: 0.85em; color: #555; font-weight: normal; line-height: 1.6; list-style-type: none; margin-left: 0;">
                    <strong>${currentLang === 'en' ? 'Historical (30d):' : 'வரலாற்று (30 நாட்கள்):'}</strong> 
                    🌧️ ${data.weather_used.historical_rain_last_30d} mm | 🌡️ ${data.weather_used.temperature}°C
                    <br>
                    <strong>${currentLang === 'en' ? 'Forecast (7d):' : 'முன்னறிவிப்பு (7 நாட்கள்):'}</strong> 
                    🌧️ ${data.weather_used.forecast_rain_next_7d} mm
                </li>
            `;
        }
    } catch (error) {
        console.error(error);
        alert(currentLang === 'en' ? "Error: Is Python backend running?" : "பிழை: Python பின்தளம் இயங்குகிறதா?");
    } finally {
        btnRecommend.innerHTML = originalText;
        btnRecommend.disabled = false;
    }
});


// ==========================================
// 4. LEAFLET DRAW TOOL & AREA CALCULATION
// ==========================================
const drawnItems = new L.FeatureGroup();
map.addLayer(drawnItems);
let currentDrawnLayer = null; 
let calculatedAcres = 0; 

const drawControl = new L.Control.Draw({
    edit: { featureGroup: drawnItems, remove: true },
    draw: {
        polygon: { allowIntersection: false, shapeOptions: { color: '#2d6a4f' } },
        polyline: false, rectangle: true, circle: false, marker: false, circlemarker: false
    }
});
map.addControl(drawControl);

map.on(L.Draw.Event.CREATED, function (e) {
    const layer = e.layer;
    drawnItems.clearLayers(); 
    drawnItems.addLayer(layer);
    currentDrawnLayer = layer;
    
    const areaInSqMeters = L.GeometryUtil.geodesicArea(layer.getLatLngs()[0]);
    calculatedAcres = parseFloat((areaInSqMeters * 0.000247105).toFixed(2)); 
    const areaInHectares = (areaInSqMeters * 0.0001).toFixed(2);

    const landAreaElement = document.getElementById('land-area-display');
    const areaText = currentLang === 'en' 
        ? `${calculatedAcres} ${translations.en.acres} (${areaInHectares} ${translations.en.hectares})`
        : `${calculatedAcres} ${translations.ta.acres} (${areaInHectares} ${translations.ta.hectares})`;

    landAreaElement.innerHTML = `<strong>${translations[currentLang].land_area}</strong> ${areaText}`;
});

map.on(L.Draw.Event.DELETED, function (e) {
     currentDrawnLayer = null;
     calculatedAcres = 0;
     const landAreaElement = document.getElementById('land-area-display');
     landAreaElement.innerHTML = `<strong>${translations[currentLang].land_area}</strong> -- acres`;
});

document.getElementById('btn-draw-field').addEventListener('click', () => {
    const polygonDrawer = document.querySelector('.leaflet-draw-draw-polygon');
    if (polygonDrawer) polygonDrawer.click();
});


// ==========================================
// 5. SIMULATED SATELLITE NDVI HEALTH MAP
// ==========================================
const btnAnalyze = document.getElementById('btn-analyze-health');

btnAnalyze.addEventListener('click', () => {
    if (!currentDrawnLayer) {
        alert(translations[currentLang].err_draw_first);
        return;
    }

    const originalText = btnAnalyze.innerHTML;
    btnAnalyze.innerHTML = translations[currentLang].health_analyzing;
    btnAnalyze.disabled = true;

    setTimeout(() => {
        const bounds = currentDrawnLayer.getBounds();
        const sw = bounds.getSouthWest();
        const ne = bounds.getNorthEast();
        const gridSize = 5;
        const latStep = (ne.lat - sw.lat) / gridSize;
        const lngStep = (ne.lng - sw.lng) / gridSize;
        const colors = ['#22c55e', '#eab308', '#ef4444']; 

        const ndviGrid = L.layerGroup().addTo(map);

        for (let i = 0; i < gridSize; i++) {
            for (let j = 0; j < gridSize; j++) {
                const rand = Math.random();
                let color = colors[0];
                if (rand > 0.7) color = colors[1];
                if (rand > 0.9) color = colors[2];

                const cellBounds = [
                    [sw.lat + (i * latStep), sw.lng + (j * lngStep)],
                    [sw.lat + ((i + 1) * latStep), sw.lng + ((j + 1) * lngStep)]
                ];

                L.rectangle(cellBounds, {
                    color: color, weight: 1, fillColor: color, fillOpacity: 0.6
                }).addTo(ndviGrid);
            }
        }

        const legend = L.control({position: 'bottomright'});
        legend.onAdd = function (map) {
            const div = L.DomUtil.create('div', 'info legend');
            div.style.backgroundColor = 'white';
            div.style.padding = '10px';
            div.style.borderRadius = '5px';
            div.style.boxShadow = '0 0 5px rgba(0,0,0,0.3)';
            div.innerHTML = `<strong>${translations[currentLang].legend_title}</strong><br>
                <span style="display:inline-block;width:12px;height:12px;background:#22c55e;margin-right:5px;"></span> Healthy<br>
                <span style="display:inline-block;width:12px;height:12px;background:#eab308;margin-right:5px;"></span> Moderate<br>
                <span style="display:inline-block;width:12px;height:12px;background:#ef4444;margin-right:5px;"></span> Stressed`;
            return div;
        };
        legend.addTo(map);

        btnAnalyze.innerHTML = originalText;
        btnAnalyze.disabled = false;
    }, 1500); 
});


// ==========================================
// 6. SMART LAND ALLOCATION MODAL
// ==========================================
const btnAllocate = document.getElementById('btn-allocate');
const modal = document.getElementById('allocation-modal');
const closeModal = document.getElementById('close-modal');
const allocationBody = document.getElementById('allocation-body');

btnAllocate.addEventListener('click', () => {
    if (calculatedAcres <= 0) {
        alert(translations[currentLang].err_draw_first);
        return;
    }

    const allocationPlan = [
        { crop: "Crop A (Main)", percent: 0.40, seedRate: 20 },
        { crop: "Crop B (Secondary)", percent: 0.30, seedRate: 15 },
        { crop: "Crop C (Support)", percent: 0.20, seedRate: 10 },
        { crop: "Crop D (Border)", percent: 0.10, seedRate: 5 }
    ];

    allocationBody.innerHTML = '';

    allocationPlan.forEach(item => {
        const areaForCrop = (calculatedAcres * item.percent).toFixed(2);
        const seedRequired = (areaForCrop * item.seedRate).toFixed(2);

        const row = document.createElement('tr');
        row.innerHTML = `
            <td><strong>${item.crop}</strong></td>
            <td>${areaForCrop} acres (${item.percent * 100}%)</td>
            <td>${seedRequired} kg</td>
        `;
        allocationBody.appendChild(row);
    });

    modal.classList.remove('hidden');
});

closeModal.addEventListener('click', () => {
    modal.classList.add('hidden');
});

window.addEventListener('click', (event) => {
    if (event.target === modal) {
        modal.classList.add('hidden');
    }
});


// ==========================================
// 7. SOIL IMAGE UPLOAD & AI CLASSIFICATION
// ==========================================
const uploadArea = document.getElementById('upload-area');
const fileInput = document.getElementById('soil-image');
const imagePreview = document.getElementById('image-preview');
const aiResultBox = document.getElementById('ai-result-box');
const aiSoilType = document.getElementById('ai-soil-type');
const aiConfidence = document.getElementById('ai-confidence');
const btnResetImage = document.getElementById('btn-reset-image');

uploadArea.addEventListener('click', () => fileInput.click());

fileInput.addEventListener('change', async function(event) {
    event.preventDefault(); 

    const file = event.target.files[0];
    if (file) {
        // 1. Show preview immediately
        const reader = new FileReader();
        reader.onload = function(e) {
            imagePreview.src = e.target.result;
            imagePreview.classList.remove('hidden');
            uploadArea.classList.add('hidden');
            aiResultBox.classList.remove('hidden');
            btnResetImage.classList.remove('hidden');
            
            // Show loading state in the result box
            aiSoilType.innerHTML = `<span style="color: #888;">Analyzing image...</span>`;
            aiConfidence.innerText = "...";
        };
        reader.readAsDataURL(file);

        // 2. Send to Python CNN Backend
        const formData = new FormData();
        formData.append('image', file);

        try {
            const response = await fetch('http://127.0.0.1:5000/analyze-soil', {
                method: 'POST',
                body: formData
            });
            const data = await response.json();
            
            if (data.status === 'success') {
                // Update the permanent result box
                const translatedSoil = currentLang === 'en' ? data.soil_type : 
                                     (data.soil_type === 'Clay' ? 'களிமண்' : 
                                     (data.soil_type === 'Sandy' ? 'மணல் மண்' : 'வண்டல் மண்'));
                
                aiSoilType.innerHTML = `<strong>${translatedSoil} Soil</strong>`;
                aiConfidence.innerText = data.confidence;

                // Auto-select the dropdown based on AI prediction
                const soilSelect = document.getElementById('soil');
                const predictedSoil = data.soil_type.toLowerCase();
                
                if (predictedSoil === 'clay') soilSelect.value = 'clay';
                if (predictedSoil === 'sandy') soilSelect.value = 'sandy';
                if (predictedSoil === 'loamy') soilSelect.value = 'loamy';

            } else {
                aiSoilType.innerHTML = `<span style="color: red;">Analysis failed.</span>`;
                aiConfidence.innerText = "--";
            }
        } catch (error) {
            console.error("Image Analysis Error:", error);
            aiSoilType.innerHTML = `<span style="color: red;">Error: Backend offline.</span>`;
            aiConfidence.innerText = "--";
        }
    }
});

// 3. Reset button logic to upload a new image
btnResetImage.addEventListener('click', () => {
    fileInput.value = ""; // Clear the file input
    imagePreview.src = "";
    imagePreview.classList.add('hidden');
    aiResultBox.classList.add('hidden');
    btnResetImage.classList.add('hidden');
    uploadArea.classList.remove('hidden'); // Show the dashed box again
});