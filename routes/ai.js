const express = require('express');
const router = express.Router();
const streamingAIService = require('../services/streamingAIService');
const { authenticateUser, optionalAuth } = require('../middleware/auth');

/**
 * @route GET /api/ai/status
 * @desc Get AI service status
 * @access Public
 */
router.get('/status', (req, res) => {
  const providerInfo = streamingAIService.getProviderInfo();
  
  res.json({
    success: true,
    message: 'AI service status',
    data: {
      ...providerInfo,
      timestamp: new Date().toISOString()
    }
  });
});

/**
 * @route POST /api/ai/chat-completion-stream
 * @desc Get streaming chat completion
 * @access Private
 */
router.post('/chat-completion-stream', authenticateUser, async (req, res) => {
  const startTime = Date.now();
  
  try {
    const { messages, temperature = 0.7, model = null } = req.body;
    const userId = req.user.id;

    if (!messages || !Array.isArray(messages)) {
      return res.status(400).json({
        success: false,
        error: 'Messages array is required'
      });
    }

    if (!streamingAIService.isAnyProviderAvailable()) {
      return res.status(503).json({
        success: false,
        error: 'No AI provider available. Please check API keys.'
      });
    }

    // Set headers for Server-Sent Events
    res.setHeader('Content-Type', 'text/event-stream');
    res.setHeader('Cache-Control', 'no-cache');
    res.setHeader('Connection', 'keep-alive');
    res.setHeader('Access-Control-Allow-Origin', '*');
    res.setHeader('Access-Control-Allow-Headers', 'Cache-Control');

    // Send initial connection event
    res.write(`data: ${JSON.stringify({
      type: 'connection',
      message: 'Connected to AI streaming service',
      timestamp: new Date().toISOString()
    })}\n\n`);

    let fullContent = '';
    let chunkCount = 0;

    // Stream AI response
    for await (const chunk of streamingAIService.getStreamingCompletion(messages, temperature, model)) {
      if (chunk.content) {
        fullContent += chunk.content;
        chunkCount++;
        
        // Send content chunk
        res.write(`data: ${JSON.stringify({
          type: 'content',
          content: chunk.content,
          chunkIndex: chunkCount,
          provider: chunk.provider,
          model: chunk.model,
          timestamp: new Date().toISOString()
        })}\n\n`);
      }

      if (chunk.isComplete) {
        // Send completion event
        res.write(`data: ${JSON.stringify({
          type: 'completion',
          fullContent: fullContent,
          totalChunks: chunkCount,
          provider: chunk.provider,
          model: chunk.model,
          processingTime: Date.now() - startTime,
          timestamp: new Date().toISOString()
        })}\n\n`);
        
        break;
      }
    }

    // Send end event
    res.write(`data: ${JSON.stringify({
      type: 'end',
      message: 'Stream completed',
      timestamp: new Date().toISOString()
    })}\n\n`);

    res.end();

  } catch (error) {
    console.error('Streaming error:', error);
    
    // Send error event
    res.write(`data: ${JSON.stringify({
      type: 'error',
      error: error.message,
      timestamp: new Date().toISOString()
    })}\n\n`);
    
    res.end();
  }
});

/**
 * @route POST /api/ai/health-chat-stream
 * @desc Get streaming health-specific chat completion
 * @access Private
 */
router.post('/health-chat-stream', authenticateUser, async (req, res) => {
  const startTime = Date.now();
  
  try {
    const { messages, temperature = 0.3, model = null } = req.body;
    const userId = req.user.id;

    if (!messages || !Array.isArray(messages)) {
      return res.status(400).json({
        success: false,
        error: 'Messages array is required'
      });
    }

    // Add health-specific system message
    const healthSystemMessage = {
      role: 'system',
      content: `You are a medical AI assistant specialized in health and wellness. You provide accurate, helpful, and responsible health information. Always remind users to consult with healthcare professionals for medical advice and never provide specific medical diagnoses or treatment recommendations. Focus on general health education, wellness tips, and helping users understand their health data.`
    };

    const enhancedMessages = [healthSystemMessage, ...messages];

    if (!streamingAIService.isAnyProviderAvailable()) {
      return res.status(503).json({
        success: false,
        error: 'No AI provider available. Please check API keys.'
      });
    }

    // Set headers for Server-Sent Events
    res.setHeader('Content-Type', 'text/event-stream');
    res.setHeader('Cache-Control', 'no-cache');
    res.setHeader('Connection', 'keep-alive');
    res.setHeader('Access-Control-Allow-Origin', '*');
    res.setHeader('Access-Control-Allow-Headers', 'Cache-Control');

    // Send initial connection event
    res.write(`data: ${JSON.stringify({
      type: 'connection',
      message: 'Connected to health AI streaming service',
      timestamp: new Date().toISOString()
    })}\n\n`);

    let fullContent = '';
    let chunkCount = 0;

    // Stream AI response
    for await (const chunk of streamingAIService.getStreamingCompletion(enhancedMessages, temperature, model)) {
      if (chunk.content) {
        fullContent += chunk.content;
        chunkCount++;
        
        // Send content chunk
        res.write(`data: ${JSON.stringify({
          type: 'content',
          content: chunk.content,
          chunkIndex: chunkCount,
          provider: chunk.provider,
          model: chunk.model,
          timestamp: new Date().toISOString()
        })}\n\n`);
      }

      if (chunk.isComplete) {
        // Send completion event
        res.write(`data: ${JSON.stringify({
          type: 'completion',
          fullContent: fullContent,
          totalChunks: chunkCount,
          provider: chunk.provider,
          model: chunk.model,
          processingTime: Date.now() - startTime,
          timestamp: new Date().toISOString()
        })}\n\n`);
        
        break;
      }
    }

    // Send end event
    res.write(`data: ${JSON.stringify({
      type: 'end',
      message: 'Health AI stream completed',
      timestamp: new Date().toISOString()
    })}\n\n`);

    res.end();

  } catch (error) {
    console.error('Health streaming error:', error);
    
    // Send error event
    res.write(`data: ${JSON.stringify({
      type: 'error',
      error: error.message,
      timestamp: new Date().toISOString()
    })}\n\n`);
    
    res.end();
  }
});

/**
 * @route POST /api/ai/test-stream
 * @desc Test streaming without authentication
 * @access Public
 */
router.post('/test-stream', async (req, res) => {
  try {
    const { messages = [
      { role: 'user', content: 'Hello! Can you tell me about health monitoring?' }
    ], temperature = 0.7, model = null } = req.body;

    if (!streamingAIService.isAnyProviderAvailable()) {
      return res.status(503).json({
        success: false,
        error: 'No AI provider available. Please check API keys.'
      });
    }

    // Set headers for Server-Sent Events
    res.setHeader('Content-Type', 'text/event-stream');
    res.setHeader('Cache-Control', 'no-cache');
    res.setHeader('Connection', 'keep-alive');
    res.setHeader('Access-Control-Allow-Origin', '*');
    res.setHeader('Access-Control-Allow-Headers', 'Cache-Control');

    // Send initial connection event
    res.write(`data: ${JSON.stringify({
      type: 'connection',
      message: 'Test streaming connection established',
      timestamp: new Date().toISOString()
    })}\n\n`);

    let fullContent = '';
    let chunkCount = 0;

    // Stream AI response
    for await (const chunk of streamingAIService.getStreamingCompletion(messages, temperature, model)) {
      if (chunk.content) {
        fullContent += chunk.content;
        chunkCount++;
        
        // Send content chunk
        res.write(`data: ${JSON.stringify({
          type: 'content',
          content: chunk.content,
          chunkIndex: chunkCount,
          provider: chunk.provider,
          model: chunk.model,
          timestamp: new Date().toISOString()
        })}\n\n`);
      }

      if (chunk.isComplete) {
        // Send completion event
        res.write(`data: ${JSON.stringify({
          type: 'completion',
          fullContent: fullContent,
          totalChunks: chunkCount,
          provider: chunk.provider,
          model: chunk.model,
          timestamp: new Date().toISOString()
        })}\n\n`);
        
        break;
      }
    }

    // Send end event
    res.write(`data: ${JSON.stringify({
      type: 'end',
      message: 'Test stream completed',
      timestamp: new Date().toISOString()
    })}\n\n`);

    res.end();

  } catch (error) {
    console.error('Test streaming error:', error);
    
    // Send error event
    res.write(`data: ${JSON.stringify({
      type: 'error',
      error: error.message,
      timestamp: new Date().toISOString()
    })}\n\n`);
    
    res.end();
  }
});

/**
 * @route POST /api/ai/simple-chat
 * @desc Simple non-streaming chat completion
 * @access Public
 */
router.post('/simple-chat', async (req, res) => {
  try {
    const { messages, temperature = 0.7, model = null } = req.body;

    if (!messages || !Array.isArray(messages)) {
      return res.status(400).json({
        success: false,
        error: 'Messages array is required'
      });
    }

    if (!streamingAIService.isAnyProviderAvailable()) {
      return res.status(503).json({
        success: false,
        error: 'No AI provider available. Please check API keys.'
      });
    }

    let fullContent = '';
    
    // Get streaming completion but collect all content
    for await (const chunk of streamingAIService.getStreamingCompletion(messages, temperature, model)) {
      if (chunk.content) {
        fullContent += chunk.content;
      }
      
      if (chunk.isComplete) {
        break;
      }
    }

    res.json({
      success: true,
      data: {
        content: fullContent,
        provider: streamingAIService.getAvailableProvider(),
        timestamp: new Date().toISOString()
      }
    });

  } catch (error) {
    console.error('Simple chat error:', error);
    res.status(500).json({
      success: false,
      error: error.message || 'Chat completion failed'
    });
  }
});

module.exports = router;
