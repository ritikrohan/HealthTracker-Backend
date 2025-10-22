const express = require('express');
const cors = require('cors');
const path = require('path');
require('dotenv').config();

// Import routes
const healthDocumentsRoutes = require('./routes/healthDocuments');
const aiRoutes = require('./routes/ai');

// Import configuration
const corsOptions = require('./corsOptions');
const { supabase } = require('./config/supabase');

const app = express();
const PORT = process.env.PORT || 3001;

// Middleware
app.use(cors(corsOptions));
app.use(express.json({ limit: '50mb' }));
app.use(express.urlencoded({ extended: true, limit: '50mb' }));

// Global request logger
app.use((req, res, next) => {
  console.log(`📥 ${req.method} ${req.path} - ${new Date().toISOString()}`);
  next();
});

// Health check endpoint
app.get('/health', (req, res) => {
  res.json({
    success: true,
    message: 'Health Tracker Backend is running',
    timestamp: new Date().toISOString(),
    version: '1.0.0'
  });
});

// API status endpoint
app.get('/api/status', (req, res) => {
  res.json({
    success: true,
    message: 'Health Tracker API is operational',
    timestamp: new Date().toISOString(),
    services: {
      database: 'connected',
      ai: 'available',
      storage: 'available'
    }
  });
});

// API routes
app.use('/api/health-documents', healthDocumentsRoutes);
app.use('/api/ai', aiRoutes);

// Test endpoints
app.get('/api/test', (req, res) => {
  res.json({
    success: true,
    message: 'Health Tracker Backend API is working!',
    timestamp: new Date().toISOString(),
    availableEndpoints: [
      'GET /health',
      'GET /api/status',
      'GET /api/test',
      'POST /api/health-documents/upload',
      'POST /api/health-documents/analyze',
      'GET /api/health-documents',
      'GET /api/health-documents/:id',
      'DELETE /api/health-documents/:id',
      'POST /api/ai/chat-completion-stream',
      'POST /api/ai/health-chat-stream',
      'POST /api/ai/test-stream',
      'POST /api/ai/simple-chat',
      'GET /api/ai/status'
    ]
  });
});

// Error handling middleware
app.use((error, req, res, next) => {
  console.error('Global error handler:', error);
  
  if (error.code === 'LIMIT_FILE_SIZE') {
    return res.status(400).json({
      success: false,
      error: 'File too large. Maximum size is 10MB.'
    });
  }
  
  if (error.message.includes('Invalid file type')) {
    return res.status(400).json({
      success: false,
      error: error.message
    });
  }
  
  res.status(500).json({
    success: false,
    error: error.message || 'Internal server error'
  });
});

// 404 handler
app.use('*', (req, res) => {
  res.status(404).json({
    success: false,
    error: 'Endpoint not found',
    availableEndpoints: [
      'GET /health',
      'GET /api/status',
      'GET /api/test',
      'POST /api/health-documents/upload',
      'POST /api/health-documents/analyze',
      'GET /api/health-documents',
      'GET /api/health-documents/:id',
      'DELETE /api/health-documents/:id',
      'POST /api/ai/chat-completion-stream',
      'POST /api/ai/health-chat-stream',
      'POST /api/ai/test-stream',
      'POST /api/ai/simple-chat',
      'GET /api/ai/status'
    ]
  });
});

// Start server
app.listen(PORT, () => {
  console.log(`🚀 Health Tracker Backend running on port ${PORT}`);
  console.log(`📊 Health check: http://localhost:${PORT}/health`);
  console.log(`🔗 API status: http://localhost:${PORT}/api/status`);
  console.log(`🧪 Test endpoint: http://localhost:${PORT}/api/test`);
  console.log(`🌍 Environment: ${process.env.NODE_ENV || 'development'}`);
  
  // Test database connection
  supabase
    .from('health_documents')
    .select('count')
    .limit(1)
    .then(() => {
      console.log('✅ Database connection successful');
    })
    .catch((error) => {
      console.error('❌ Database connection failed:', error.message);
    });
});

// Graceful shutdown
process.on('SIGTERM', () => {
  console.log('🛑 SIGTERM received, shutting down gracefully');
  process.exit(0);
});

process.on('SIGINT', () => {
  console.log('🛑 SIGINT received, shutting down gracefully');
  process.exit(0);
});

module.exports = app;
