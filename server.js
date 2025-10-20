const express = require('express');
const cors = require('cors');
const app = express();

// Middleware
app.use(cors());
app.use(express.json());

// Storage
const otpStorage = new Map();
const userSessions = new Map();

// ==========================================
// DEVICE REGISTRATION
// ==========================================
app.post('/api/register', (req, res) => {
    const { device_id } = req.body;
    
    if (!device_id) {
        return res.status(400).json({ error: 'Device ID required' });
    }
    
    const userId = 'user_' + Date.now() + '_' + Math.random().toString(36).substr(2, 9);
    
    userSessions.set(device_id, {
        userId: userId,
        registeredAt: Date.now()
    });
    
    console.log(`✓ Device registered: ${device_id} -> ${userId}`);
    
    res.json({
        user_id: userId,
        message: 'Registration successful'
    });
});

// ==========================================
// OTP SUBMISSION (from Android app)
// ==========================================
app.post('/api/otp/submit', (req, res) => {
    const { device_id, otp, sender, message } = req.body;
    
    if (!device_id || !otp) {
        return res.status(400).json({ error: 'Device ID and OTP required' });
    }
    
    const session = userSessions.get(device_id);
    if (!session) {
        return res.status(401).json({ error: 'Device not registered' });
    }
    
    const otpData = {
        otp: otp,
        sender: sender || 'Unknown',
        message: message || '',
        timestamp: Date.now(),
        deviceId: device_id,
        userId: session.userId
    };
    
    otpStorage.set(session.userId, otpData);
    
    // Auto-delete after 5 minutes
    setTimeout(() => {
        otpStorage.delete(session.userId);
    }, 5 * 60 * 1000);
    
    console.log(`✓ OTP received from ${device_id}: ${otp}`);
    
    res.json({ 
        success: true,
        message: 'OTP stored successfully'
    });
});

// ==========================================
// OTP RETRIEVAL (from browser)
// ==========================================
app.get('/api/otp/get/:userId', (req, res) => {
    const userId = req.params.userId;
    
    const otpData = otpStorage.get(userId);
    
    if (!otpData) {
        return res.json({ 
            otp: null,
            message: 'No OTP available'
        });
    }
    
    // Check if OTP is still fresh (within 5 minutes)
    const ageMinutes = (Date.now() - otpData.timestamp) / 1000 / 60;
    
    if (ageMinutes > 5) {
        otpStorage.delete(userId);
        return res.json({ 
            otp: null,
            message: 'OTP expired'
        });
    }
    
    res.json({
        otp: otpData.otp,
        sender: otpData.sender,
        age_seconds: Math.floor((Date.now() - otpData.timestamp) / 1000),
        message: otpData.message
    });
});

// ==========================================
// HEALTH CHECK
// ==========================================
app.get('/health', (req, res) => {
    res.json({ 
        status: 'ok',
        timestamp: Date.now(),
        active_users: userSessions.size,
        stored_otps: otpStorage.size,
        message: 'OTP Relay Server Running'
    });
});

// ==========================================
// HOME PAGE
// ==========================================
app.get('/', (req, res) => {
    res.send(`
        <!DOCTYPE html>
        <html>
        <head>
            <title>OTP Relay Server</title>
            <style>
                body {
                    font-family: Arial, sans-serif;
                    max-width: 800px;
                    margin: 50px auto;
                    padding: 20px;
                    background: #f5f5f5;
                }
                .container {
                    background: white;
                    padding: 30px;
                    border-radius: 10px;
                    box-shadow: 0 2px 10px rgba(0,0,0,0.1);
                }
                h1 { color: #4CAF50; }
                .status { 
                    background: #d4edda;
                    color: #155724;
                    padding: 15px;
                    border-radius: 5px;
                    margin: 20px 0;
                }
                .endpoint {
                    background: #f8f9fa;
                    padding: 10px;
                    margin: 10px 0;
                    border-left: 4px solid #4CAF50;
                    font-family: monospace;
                }
                code {
                    background: #e9ecef;
                    padding: 2px 6px;
                    border-radius: 3px;
                }
            </style>
        </head>
        <body>
            <div class="container">
                <h1>🔐 OTP Relay Server</h1>
                <div class="status">
                    ✅ Server is running successfully!<br>
                    Active Users: ${userSessions.size}<br>
                    Stored OTPs: ${otpStorage.size}
                </div>
                
                <h2>API Endpoints</h2>
                <div class="endpoint">POST /api/register</div>
                <div class="endpoint">POST /api/otp/submit</div>
                <div class="endpoint">GET /api/otp/get/:userId</div>
                <div class="endpoint">GET /health</div>
                
                <h2>How to Use</h2>
                <ol>
                    <li>Register your Android app with <code>/api/register</code></li>
                    <li>App sends OTP to <code>/api/otp/submit</code></li>
                    <li>Browser fetches OTP from <code>/api/otp/get/:userId</code></li>
                </ol>
            </div>
        </body>
        </html>
    `);
});

// ==========================================
// START SERVER
// ==========================================
const PORT = process.env.PORT || 3000;
app.listen(PORT, () => {
    console.log(`
╔═══════════════════════════════════════╗
║   OTP Relay Server Started            ║
║   Port: ${PORT}                       ║
║   Status: ✓ Running                   ║
╚═══════════════════════════════════════╝
    `);
});
