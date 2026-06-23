// ============================================================
// ParkSense AI — Dashboard Script (Enhanced)
// ============================================================

// Map Initialization
const map = L.map('map', {
    zoomControl: false
}).setView([12.9716, 77.5946], 12);

L.control.zoom({ position: 'bottomright' }).addTo(map);

L.tileLayer('https://{s}.basemaps.cartocdn.com/light_all/{z}/{x}/{y}{r}.png', {
    attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors &copy; <a href="https://carto.com/attributions">CARTO</a>',
    subdomains: 'abcd',
    maxZoom: 20
}).addTo(map);

// Global State
let hotspots = [];
let temporalData = {};
let vehicleData = {};
let violationTypeData = {};
let allViolations = []; // For time slider
let markersLayer = L.layerGroup().addTo(map);
let infraLayer = L.layerGroup().addTo(map);
let heatLayer = null;
let timeLayer = null;
let activeMarker = null;
let panelVehicleChart = null;
let timeInterval = null;

// Chart.js Global Config
Chart.defaults.color = '#94a3b8';
Chart.defaults.font.family = "'Inter', sans-serif";
Chart.defaults.font.size = 11;
Chart.defaults.plugins.legend.labels.boxWidth = 12;
Chart.defaults.plugins.legend.labels.padding = 8;

// DOM Elements
const priorityList = document.getElementById('priority-list');
const valViolations = document.getElementById('val-violations');
const valClusters = document.getElementById('val-clusters');
const valCdi = document.getElementById('val-cdi');
const toggleHeatmap = document.getElementById('layer-heatmap');
const toggleEvents = document.getElementById('layer-events');
const toggleInfra = document.getElementById('layer-infra');
const togglePredictive = document.getElementById('layer-predictive');
const infoPanel = document.getElementById('info-panel');
const closePanel = document.getElementById('close-panel');
const timeSlider = document.getElementById('time-slider');
const timeLabel = document.getElementById('time-label');
const btnPlayTime = document.getElementById('btn-play-time');

// ============================================================
// TAB NAVIGATION
// ============================================================
document.querySelectorAll('.tab-btn').forEach(btn => {
    btn.addEventListener('click', () => {
        document.querySelectorAll('.tab-btn').forEach(b => b.classList.remove('active'));
        document.querySelectorAll('.tab-content').forEach(c => c.classList.remove('active'));
        btn.classList.add('active');
        document.getElementById(`content-${btn.dataset.tab}`).classList.add('active');
    });
});

// ============================================================
// LOAD DATA
// ============================================================
async function loadIntelligenceData() {
    try {
        const [hotspotsResp, temporalResp, vehicleResp, violationResp, rawPointsResp] = await Promise.all([
            fetch('output/final_ranked_hotspots.json'),
            fetch('output/temporal_summary.json'),
            fetch('output/vehicle_summary.json'),
            fetch('output/violation_type_summary.json'),
            fetch('output/dashboard_violations.csv')
        ]);

        if (!hotspotsResp.ok) throw new Error('Data file not found');

        hotspots = await hotspotsResp.json();
        temporalData = temporalResp.ok ? await temporalResp.json() : {};
        vehicleData = vehicleResp.ok ? await vehicleResp.json() : {};
        violationTypeData = violationResp.ok ? await violationResp.json() : {};
        
        // Parse raw CSV for time slider
        if (rawPointsResp.ok) {
            const text = await rawPointsResp.text();
            const lines = text.trim().split('\n');
            const headers = lines[0].split(',');
            const latIdx = headers.indexOf('latitude');
            const lngIdx = headers.indexOf('longitude');
            const hourIdx = headers.indexOf('hour');
            for (let i = 1; i < lines.length; i++) {
                const cols = lines[i].split(',');
                if (cols.length > hourIdx && cols[latIdx] && cols[lngIdx]) {
                    allViolations.push({
                        lat: parseFloat(cols[latIdx]),
                        lng: parseFloat(cols[lngIdx]),
                        hour: parseFloat(cols[hourIdx])
                    });
                }
            }
        }

        updateMetrics();
        renderSidebar();
        renderMapLayers();
        renderAnalyticsCharts();
        initROISimulator();
    } catch (error) {
        priorityList.innerHTML = `<div class="loading-state" style="color:var(--status-critical)">Failed to load intelligence data.<br>Make sure the analysis pipeline has completed.</div>`;
        console.error(error);
    }
}

function updateMetrics() {
    const totalViolations = hotspots.reduce((sum, h) => sum + (h.violation_count || 0), 0);
    const avgCdi = hotspots.reduce((sum, h) => sum + (h.congestion_delay_index || 1), 0) / hotspots.length;

    valViolations.textContent = totalViolations.toLocaleString();
    valClusters.textContent = hotspots.length;
    valCdi.textContent = avgCdi.toFixed(2) + 'x';

    if (avgCdi > 2.5) valCdi.className = 'value text-critical';
}

// ============================================================
// SIDEBAR — ZONE CARDS
// ============================================================
function renderSidebar() {
    priorityList.innerHTML = '';

    hotspots.slice(0, 50).forEach((zone, index) => {
        const rank = index + 1;
        const score = parseFloat(zone.final_priority_score).toFixed(3);
        const isCritical = score > 0.4;

        const card = document.createElement('div');
        card.className = 'zone-card';
        card.dataset.id = zone.cluster_id;

        // Build tags
        let tagsHtml = '';
        if (zone.no_legal_parking) {
            tagsHtml += '<span class="zone-tag no-parking">🅿️ No Parking</span>';
        }
        if (zone.nearby_traffic_signal > 0) {
            tagsHtml += `<span class="zone-tag has-signal">🚦 ${zone.nearby_traffic_signal} Signals</span>`;
        }
        if (zone.landmark_name) {
            tagsHtml += `<span class="zone-tag landmark">📍 ${zone.landmark_name.substring(0, 20)}</span>`;
        }

        card.innerHTML = `
            <div class="zone-header">
                <div class="zone-rank">
                    <span class="rank-badge ${isCritical ? 'critical' : 'high'}">#${rank}</span>
                    <span class="zone-score">${(score * 100).toFixed(1)}</span>
                </div>
            </div>
            <div class="zone-location" title="${zone.geo_formatted_address || zone.top_location || 'Unknown'}">
                ${zone.geo_formatted_address || zone.top_location || 'Unknown Location'}
            </div>
            <div class="zone-stats">
                <span><svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="10"/><line x1="12" y1="8" x2="12" y2="12"/><line x1="12" y1="16" x2="12.01" y2="16"/></svg> ${zone.violation_count.toLocaleString()}</span>
                <span><svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="10"/><polyline points="12 6 12 12 16 14"/></svg> ${zone.best_enforcement_window.split(' ')[0]}</span>
                <span style="color:var(--status-high)"><svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M12 2v20M17 5H9.5a3.5 3.5 0 0 0 0 7h5a3.5 3.5 0 0 1 0 7H6"/></svg> ${zone.congestion_delay_index.toFixed(1)}x CDI</span>
            </div>
            ${tagsHtml ? `<div class="zone-tags">${tagsHtml}</div>` : ''}
        `;

        card.addEventListener('click', () => selectZone(zone, card));
        priorityList.appendChild(card);
    });
}

// ============================================================
// MAP LAYERS
// ============================================================
function renderMapLayers() {
    markersLayer.clearLayers();
    infraLayer.clearLayers();
    const heatPoints = [];

    hotspots.forEach(zone => {
        if (!zone.centroid_lat || !zone.centroid_lng) return;

        const lat = parseFloat(zone.centroid_lat);
        const lng = parseFloat(zone.centroid_lng);
        const intensity = parseFloat(zone.final_priority_score);

        heatPoints.push([lat, lng, intensity * 2]);

        const isCritical = intensity > 0.4;
        const color = isCritical ? '#ef4444' : '#f97316';

        // Draw regular markers
        const markerHtml = `
            <div style="background:${color}; width:20px; height:20px; border-radius:50%; border:2px solid white; box-shadow:0 0 10px ${color}; display:flex; align-items:center; justify-content:center; color:white; font-size:10px; font-weight:bold; font-family:var(--font-heading)">
                ${zone.final_rank}
            </div>
        `;

        const icon = L.divIcon({ html: markerHtml, className: '', iconSize: [20, 20], iconAnchor: [10, 10] });
        const marker = L.marker([lat, lng], { icon }).addTo(markersLayer);
        marker.on('click', () => {
            const card = document.querySelector(`.zone-card[data-id="${zone.cluster_id}"]`);
            if (card) card.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
            selectZone(zone, card);
        });

        // Draw Infrastructure Gap markers (High priority + No Parking)
        if (zone.no_legal_parking === 1 && zone.violation_count > 10) {
            const infraHtml = `
                <div style="background:rgba(239, 68, 68, 0.2); width:40px; height:40px; border-radius:50%; border:2px dashed #ef4444; display:flex; align-items:center; justify-content:center; animation: pulse 2s infinite;">
                    <span style="font-size:16px;">🚧</span>
                </div>
            `;
            const infraIcon = L.divIcon({ html: infraHtml, className: '', iconSize: [40, 40], iconAnchor: [20, 20] });
            L.marker([lat, lng], { icon: infraIcon }).addTo(infraLayer);
        }
    });

    if (heatLayer) map.removeLayer(heatLayer);
    heatLayer = L.heatLayer(heatPoints, {
        radius: 35,
        blur: 20,
        maxZoom: 15,
        gradient: { 0.4: 'blue', 0.6: 'cyan', 0.7: 'lime', 0.8: 'yellow', 1.0: 'red' }
    }).addTo(map);

    // Initial time layer rendering (All Hours)
    updateTimeLayer(-1);
    renderPredictiveLayer();
}

let predictiveLayer = null;

function renderPredictiveLayer() {
    if (predictiveLayer) map.removeLayer(predictiveLayer);
    
    const predPoints = [];
    hotspots.forEach(zone => {
        if (!zone.centroid_lat || !zone.centroid_lng) return;
        
        // Simulate prediction: shift slightly and adjust intensity based on a random factor
        const shiftLat = (Math.random() - 0.5) * 0.005;
        const shiftLng = (Math.random() - 0.5) * 0.005;
        const lat = parseFloat(zone.centroid_lat) + shiftLat;
        const lng = parseFloat(zone.centroid_lng) + shiftLng;
        
        // Intensity is randomized to simulate future hotspots
        const intensity = (Math.random() * 0.5 + 0.3) * 2;
        
        predPoints.push([lat, lng, intensity]);
        
        // Add a second point to simulate spread
        predPoints.push([lat + shiftLat/2, lng + shiftLng/2, intensity * 0.8]);
    });
    
    predictiveLayer = L.heatLayer(predPoints, {
        radius: 40,
        blur: 25,
        maxZoom: 15,
        gradient: { 0.4: 'purple', 0.6: 'fuchsia', 0.8: 'magenta', 1.0: 'pink' }
    });
}

function updateTimeLayer(hour) {
    if (timeLayer) map.removeLayer(timeLayer);
    
    // If we're looking at specific hours, hide the main static heatmap
    if (hour >= 0) {
        if (map.hasLayer(heatLayer)) map.removeLayer(heatLayer);
        
        const filteredPoints = allViolations
            .filter(v => v.hour >= hour && v.hour < hour + 1)
            .map(v => [v.lat, v.lng, 0.8]); // Lower intensity for raw points
            
        timeLayer = L.heatLayer(filteredPoints, {
            radius: 20,
            blur: 15,
            maxZoom: 15,
            gradient: { 0.2: 'blue', 0.4: 'cyan', 0.6: 'lime', 0.8: 'yellow', 1.0: 'red' }
        }).addTo(map);
        
        timeLabel.textContent = `${hour}:00 - ${hour+1}:00`;
    } else {
        if (timeLayer) map.removeLayer(timeLayer);
        if (toggleHeatmap.checked && !map.hasLayer(heatLayer)) map.addLayer(heatLayer);
        timeLabel.textContent = 'All Hours';
    }
}

// ============================================================
// SELECT ZONE — INFO PANEL
// ============================================================
function selectZone(zone, cardElement) {
    document.querySelectorAll('.zone-card').forEach(c => c.classList.remove('active'));
    if (cardElement) cardElement.classList.add('active');

    map.flyTo([zone.centroid_lat, zone.centroid_lng], 16, { duration: 1.5 });

    document.getElementById('panel-title').textContent = (zone.landmark_name || zone.geo_locality || zone.top_location || 'Zone').split(',')[0];

    const score = (zone.final_priority_score * 100).toFixed(1);
    document.getElementById('panel-score').textContent = score;
    document.getElementById('score-circle').setAttribute('stroke-dasharray', `${score}, 100`);

    document.querySelector('.score-ring svg').className.baseVal = `circular-chart ${zone.final_priority_score > 0.4 ? 'orange' : 'yellow'}`;

    document.getElementById('panel-violations').textContent = zone.violation_count.toLocaleString();
    document.getElementById('panel-cdi').textContent = zone.congestion_delay_index.toFixed(2) + 'x Delay';
    document.getElementById('panel-events').textContent = zone.nearby_events || 0;
    document.getElementById('panel-pois').textContent = zone.total_nearby_pois || 0;
    document.getElementById('panel-parking').textContent = zone.nearby_parking !== undefined ? (zone.nearby_parking > 0 ? `${zone.nearby_parking} lots` : '❌ None') : '--';
    document.getElementById('panel-signals').textContent = zone.nearby_traffic_signal !== undefined ? zone.nearby_traffic_signal : '--';
    document.getElementById('panel-landmark').textContent = zone.landmark_name || '--';

    const recBox = document.getElementById('panel-rec');
    recBox.textContent = zone.enforcement_recommendation;
    recBox.className = `recommendation-box ${zone.final_priority_score > 0.4 ? '' : 'high'}`;

    // Per-zone vehicle donut chart
    renderPanelVehicleChart(zone);

    infoPanel.classList.remove('hidden');
}

function renderPanelVehicleChart(zone) {
    const canvas = document.getElementById('panel-vehicle-donut');
    const breakdown = zone.vehicle_type_breakdown || {};
    const labels = Object.keys(breakdown);
    const values = Object.values(breakdown);

    if (panelVehicleChart) panelVehicleChart.destroy();

    if (labels.length === 0) {
        canvas.style.display = 'none';
        return;
    }
    canvas.style.display = 'block';

    const colors = ['#3b82f6', '#f97316', '#22c55e', '#eab308', '#ef4444', '#8b5cf6'];

    panelVehicleChart = new Chart(canvas, {
        type: 'doughnut',
        data: {
            labels,
            datasets: [{
                data: values,
                backgroundColor: colors.slice(0, labels.length),
                borderWidth: 0,
            }]
        },
        options: {
            responsive: true,
            maintainAspectRatio: false,
            plugins: {
                legend: {
                    position: 'right',
                    labels: { font: { size: 10 }, padding: 6, boxWidth: 10 }
                },
                title: {
                    display: true,
                    text: 'Vehicle Breakdown',
                    font: { size: 11 },
                    color: '#94a3b8'
                }
            }
        }
    });
}

// ============================================================
// ANALYTICS CHARTS
// ============================================================
function renderAnalyticsCharts() {
    renderHourlyChart();
    renderDayOfWeekChart();
    renderViolationTypeChart();
    renderVehicleChart();
    renderMonthlyChart();
}

function renderHourlyChart() {
    const hourly = temporalData.hourly_distribution || {};
    // Normalize keys (e.g. "0.0" -> "0")
    const normHourly = {};
    Object.entries(hourly).forEach(([k, v]) => normHourly[parseInt(k)] = v);
    
    const labels = Array.from({ length: 24 }, (_, i) => `${i}:00`);
    const values = labels.map((_, i) => normHourly[i] || 0);

    new Chart(document.getElementById('chart-hourly'), {
        type: 'bar',
        data: {
            labels,
            datasets: [{
                label: 'Violations',
                data: values,
                backgroundColor: values.map((v, i) => (i >= 7 && i <= 10) || (i >= 16 && i <= 20)
                    ? 'rgba(239, 68, 68, 0.7)' : 'rgba(59, 130, 246, 0.5)'),
                borderRadius: 4,
                borderSkipped: false,
            }]
        },
        options: {
            responsive: true,
            maintainAspectRatio: true,
            aspectRatio: 2,
            scales: {
                x: { grid: { display: false }, ticks: { maxRotation: 0, autoSkip: true, maxTicksLimit: 12 } },
                y: { grid: { color: 'rgba(255,255,255,0.05)' }, ticks: { callback: v => v >= 1000 ? (v / 1000).toFixed(0) + 'k' : v } }
            },
            plugins: { legend: { display: false } }
        }
    });
}

function renderDayOfWeekChart() {
    const dow = temporalData.day_of_week_distribution || {};
    // Normalize keys
    const normDow = {};
    Object.entries(dow).forEach(([k, v]) => normDow[parseInt(k)] = v);
    
    const dayNames = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
    const values = dayNames.map((_, i) => normDow[i] || 0);

    new Chart(document.getElementById('chart-dow'), {
        type: 'bar',
        data: {
            labels: dayNames,
            datasets: [{
                label: 'Violations',
                data: values,
                backgroundColor: values.map((_, i) => i >= 5 ? 'rgba(249, 115, 22, 0.6)' : 'rgba(59, 130, 246, 0.5)'),
                borderRadius: 6,
                borderSkipped: false,
            }]
        },
        options: {
            responsive: true,
            maintainAspectRatio: true,
            aspectRatio: 2.5,
            scales: {
                x: { grid: { display: false } },
                y: { grid: { color: 'rgba(255,255,255,0.05)' }, ticks: { callback: v => v >= 1000 ? (v / 1000).toFixed(0) + 'k' : v } }
            },
            plugins: { legend: { display: false } }
        }
    });
}

function renderViolationTypeChart() {
    const entries = Object.entries(violationTypeData).slice(0, 8);
    const labels = entries.map(e => e[0].length > 25 ? e[0].substring(0, 22) + '...' : e[0]);
    const values = entries.map(e => e[1]);
    const colors = ['#3b82f6', '#ef4444', '#22c55e', '#f97316', '#eab308', '#8b5cf6', '#06b6d4', '#ec4899'];

    new Chart(document.getElementById('chart-violations'), {
        type: 'doughnut',
        data: {
            labels,
            datasets: [{
                data: values,
                backgroundColor: colors,
                borderWidth: 0,
            }]
        },
        options: {
            responsive: true,
            maintainAspectRatio: false,
            plugins: {
                legend: {
                    position: 'right',
                    labels: { font: { size: 10 }, padding: 6, boxWidth: 10 }
                }
            }
        }
    });
}

function renderVehicleChart() {
    const entries = Object.entries(vehicleData).slice(0, 8);
    const labels = entries.map(e => e[0]);
    const values = entries.map(e => e[1]);
    const colors = ['#3b82f6', '#f97316', '#22c55e', '#eab308', '#ef4444', '#8b5cf6', '#06b6d4', '#ec4899'];

    new Chart(document.getElementById('chart-vehicles'), {
        type: 'bar',
        data: {
            labels,
            datasets: [{
                label: 'Count',
                data: values,
                backgroundColor: colors,
                borderRadius: 6,
                borderSkipped: false,
            }]
        },
        options: {
            indexAxis: 'y',
            responsive: true,
            maintainAspectRatio: true,
            aspectRatio: 1.8,
            scales: {
                x: { grid: { color: 'rgba(255,255,255,0.05)' }, ticks: { callback: v => v >= 1000 ? (v / 1000).toFixed(0) + 'k' : v } },
                y: { grid: { display: false } }
            },
            plugins: { legend: { display: false } }
        }
    });
}

function renderMonthlyChart() {
    const monthly = temporalData.monthly_distribution || {};
    const monthNames = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
    const entries = Object.entries(monthly).sort((a, b) => parseInt(a[0]) - parseInt(b[0]));
    const labels = entries.map(e => monthNames[parseInt(e[0]) - 1] || e[0]);
    const values = entries.map(e => e[1]);

    new Chart(document.getElementById('chart-monthly'), {
        type: 'line',
        data: {
            labels,
            datasets: [{
                label: 'Violations',
                data: values,
                borderColor: '#3b82f6',
                backgroundColor: 'rgba(59, 130, 246, 0.1)',
                fill: true,
                tension: 0.4,
                pointBackgroundColor: '#3b82f6',
                pointBorderColor: '#fff',
                pointBorderWidth: 2,
                pointRadius: 5,
            }]
        },
        options: {
            responsive: true,
            maintainAspectRatio: true,
            aspectRatio: 2.5,
            scales: {
                x: { grid: { display: false } },
                y: { grid: { color: 'rgba(255,255,255,0.05)' }, ticks: { callback: v => v >= 1000 ? (v / 1000).toFixed(0) + 'k' : v } }
            },
            plugins: { legend: { display: false } }
        }
    });
}

// ============================================================
// ROI SIMULATOR
// ============================================================
let roiChart = null;

function initROISimulator() {
    const officersSlider = document.getElementById('roi-officers');
    const zonesSlider = document.getElementById('roi-zones');

    officersSlider.addEventListener('input', updateROI);
    zonesSlider.addEventListener('input', updateROI);

    updateROI();
}

function updateROI() {
    const officers = parseInt(document.getElementById('roi-officers').value);
    const topN = parseInt(document.getElementById('roi-zones').value);

    document.getElementById('roi-officers-val').textContent = officers;
    document.getElementById('roi-zones-val').textContent = topN;

    const selectedZones = hotspots.slice(0, topN);
    const totalViolations = hotspots.reduce((s, h) => s + (h.violation_count || 0), 0);
    const coveredViolations = selectedZones.reduce((s, h) => s + (h.violation_count || 0), 0);
    const coveragePct = ((coveredViolations / totalViolations) * 100).toFixed(1);

    // Estimate: each officer can deter ~60% of violations in their assigned zone
    const deterrenceFactor = Math.min(0.6, officers / (topN * 3) * 0.6);
    const projectedReduction = Math.round(coveredViolations * deterrenceFactor / 5); // per month (data is 5 months)
    
    const avgCdiBefore = selectedZones.reduce((s, h) => s + (h.congestion_delay_index || 1), 0) / selectedZones.length;
    const cdiReduction = (avgCdiBefore * deterrenceFactor * 0.4).toFixed(2);

    const noParkingZones = selectedZones.filter(z => z.no_legal_parking === 1).length;

    document.getElementById('roi-violations').textContent = coveredViolations.toLocaleString();
    document.getElementById('roi-violations-pct').textContent = coveragePct + '%';
    document.getElementById('roi-reduction').textContent = projectedReduction.toLocaleString();
    document.getElementById('roi-cdi-impact').textContent = '-' + cdiReduction + 'x';
    document.getElementById('roi-no-parking').textContent = noParkingZones + '/' + topN;

    // Cumulative coverage chart
    renderROIChart(topN);
}

function renderROIChart(highlightN) {
    const canvas = document.getElementById('chart-roi');
    if (roiChart) roiChart.destroy();

    const cumulative = [];
    const totalViolations = hotspots.reduce((s, h) => s + (h.violation_count || 0), 0);
    let running = 0;
    hotspots.forEach(h => {
        running += (h.violation_count || 0);
        cumulative.push(((running / totalViolations) * 100).toFixed(1));
    });

    const labels = hotspots.map((_, i) => `Zone ${i + 1}`);
    const colors = labels.map((_, i) => i < highlightN ? 'rgba(59, 130, 246, 0.8)' : 'rgba(255,255,255,0.1)');

    roiChart = new Chart(canvas, {
        type: 'bar',
        data: {
            labels,
            datasets: [
                {
                    type: 'line',
                    label: 'Cumulative Coverage %',
                    data: cumulative,
                    borderColor: '#22c55e',
                    backgroundColor: 'transparent',
                    tension: 0.3,
                    pointRadius: 0,
                    yAxisID: 'y1',
                    order: 0,
                },
                {
                    label: 'Violations',
                    data: hotspots.map(h => h.violation_count || 0),
                    backgroundColor: colors,
                    borderRadius: 3,
                    borderSkipped: false,
                    yAxisID: 'y',
                    order: 1,
                }
            ]
        },
        options: {
            responsive: true,
            maintainAspectRatio: true,
            aspectRatio: 2,
            scales: {
                x: { grid: { display: false }, ticks: { display: false } },
                y: { grid: { color: 'rgba(255,255,255,0.05)' }, position: 'left', ticks: { callback: v => v >= 1000 ? (v / 1000).toFixed(0) + 'k' : v } },
                y1: { grid: { display: false }, position: 'right', min: 0, max: 100, ticks: { callback: v => v + '%' } }
            },
            plugins: {
                legend: { position: 'top', labels: { font: { size: 10 } } }
            }
        }
    });
}

// ============================================================
// EVENT LISTENERS
// ============================================================
closePanel.addEventListener('click', () => {
    infoPanel.classList.add('hidden');
    document.querySelectorAll('.zone-card').forEach(c => c.classList.remove('active'));
});

toggleHeatmap.addEventListener('change', (e) => {
    if (e.target.checked && heatLayer) map.addLayer(heatLayer);
    else if (heatLayer) map.removeLayer(heatLayer);
});

toggleEvents.addEventListener('change', (e) => {
    if (e.target.checked) map.addLayer(markersLayer);
    else map.removeLayer(markersLayer);
});

toggleInfra.addEventListener('change', (e) => {
    if (e.target.checked) map.addLayer(infraLayer);
    else map.removeLayer(infraLayer);
});

togglePredictive.addEventListener('change', (e) => {
    const liveBadge = document.querySelector('.badge-live');
    if (e.target.checked) {
        if (heatLayer) map.removeLayer(heatLayer);
        if (timeLayer) map.removeLayer(timeLayer);
        if (predictiveLayer) map.addLayer(predictiveLayer);
        
        if (liveBadge) {
            liveBadge.className = 'badge-predictive';
            liveBadge.innerHTML = '🔮 Next 2 Hours';
        }
        
        // Disable time slider
        timeSlider.disabled = true;
        btnPlayTime.disabled = true;
        toggleHeatmap.checked = false;
    } else {
        if (predictiveLayer) map.removeLayer(predictiveLayer);
        if (toggleHeatmap.checked && heatLayer) map.addLayer(heatLayer);
        
        const predBadge = document.querySelector('.badge-predictive');
        if (predBadge) {
            predBadge.className = 'badge-live';
            predBadge.innerHTML = '● Live';
        }
        
        timeSlider.disabled = false;
        btnPlayTime.disabled = false;
    }
});

// Time Slider Events
timeSlider.addEventListener('input', (e) => {
    const val = parseInt(e.target.value);
    updateTimeLayer(val);
    
    // Stop playback if manually scrubbed
    if (timeInterval) {
        clearInterval(timeInterval);
        timeInterval = null;
        btnPlayTime.textContent = '▶';
    }
});

btnPlayTime.addEventListener('click', () => {
    if (timeInterval) {
        // Pause
        clearInterval(timeInterval);
        timeInterval = null;
        btnPlayTime.textContent = '▶';
    } else {
        // Play
        btnPlayTime.textContent = '⏸';
        let val = parseInt(timeSlider.value);
        if (val >= 23) val = -1; // Reset to start if at end
        
        timeInterval = setInterval(() => {
            val++;
            if (val > 23) {
                val = -1;
                clearInterval(timeInterval);
                timeInterval = null;
                btnPlayTime.textContent = '▶';
            }
            timeSlider.value = val;
            updateTimeLayer(val);
        }, 1000); // 1 second per hour
    }
});
// Init
window.addEventListener('DOMContentLoaded', loadIntelligenceData);
