const express = require('express');
const router = express.Router();
const streamingAIService = require('../services/streamingAIService');
const { authenticateUser } = require('../middleware/auth');

// Test endpoint to verify fast streaming routes are loaded (public)
router.get('/test', (req, res) => {
  res.json({
    success: true,
    message: 'Fast streaming routes are loaded and working!',
    timestamp: new Date().toISOString(),
    availableEndpoints: [
      'POST /api/ai/fast-chat-completion-stream',
      'POST /api/ai/ultra-fast-chat-completion-stream'
    ]
  });
});

// Public test endpoint for fast streaming
router.get('/fast-test', (req, res) => {
  res.json({
    success: true,
    message: 'Fast streaming routes are accessible!',
    timestamp: new Date().toISOString()
  });
});

/**
 * @route POST /api/ai/fast-chat-completion-stream
 * @desc Get ultra-fast streaming completion from AI
 * @access Private
 */
router.post('/fast-chat-completion-stream', authenticateUser, async (req, res) => {
  const startTime = Date.now();
  
  try {
    const { messages, temperature = 0.7, model = null } = req.body;
    const userId = req.user.id;

    if (!userId) {
      return res.status(401).json({
        success: false,
        error: 'User not authenticated'
      });
    }

    if (!messages || !Array.isArray(messages)) {
      return res.status(400).json({
        success: false,
        error: 'Messages array is required'
      });
    }

    if (!streamingAIService.isAnyProviderAvailable()) {
      return res.status(503).json({
        success: false,
        error: 'No AI provider available'
      });
    }

    // OPTIMIZATION: Set ultra-fast streaming headers
    res.setHeader('Content-Type', 'text/event-stream');
    res.setHeader('Cache-Control', 'no-cache, no-transform');
    res.setHeader('Connection', 'keep-alive');
    res.setHeader('Access-Control-Allow-Origin', '*');
    res.setHeader('Access-Control-Allow-Headers', 'Cache-Control, Authorization, Content-Type');
    res.setHeader('Access-Control-Allow-Methods', 'POST, OPTIONS');
    res.setHeader('X-Accel-Buffering', 'no'); // Disable nginx buffering

    // Send initial connection event
    res.write(`data: ${JSON.stringify({
      type: 'connected',
      timestamp: Date.now()
    })}\n\n`);

    try {
      let totalChunks = 0;
      let totalContent = '';
      
      // OPTIMIZATION: Use fast streaming with minimal overhead
      for await (const chunk of streamingAIService.getStreamingCompletion(messages, temperature, model)) {
        totalChunks++;
        totalContent = chunk.fullContent || totalContent;
        
        // OPTIMIZATION: Send only essential data
        const chunkData = {
          type: 'chunk',
          content: chunk.content, // Delta content only
          fullContent: chunk.fullContent, // Full content for reference
          isComplete: chunk.isComplete,
          provider: chunk.provider,
          model: chunk.model,
          chunkIndex: totalChunks
        };
        
        res.write(`data: ${JSON.stringify(chunkData)}\n\n`);
        
        // OPTIMIZATION: Flush immediately for faster delivery
        if (res.flush) {
          res.flush();
        }
        
        if (chunk.isComplete) {
          break;
        }
      }

      // Send completion event with performance metrics
      const processingTime = Date.now() - startTime;
      res.write(`data: ${JSON.stringify({
        type: 'completion',
        fullContent: totalContent,
        totalChunks: totalChunks,
        processingTime: processingTime,
        chunksPerSecond: Math.round(totalChunks / (processingTime / 1000)),
        timestamp: Date.now()
      })}\n\n`);

    } catch (streamError) {
      console.error('Fast streaming error:', streamError);
      res.write(`data: ${JSON.stringify({
        type: 'error',
        error: streamError.message,
        timestamp: Date.now()
      })}\n\n`);
    }

    // Send end event
    res.write(`data: ${JSON.stringify({
      type: 'end',
      message: 'Fast stream completed',
      timestamp: Date.now()
    })}\n\n`);

    res.end();

  } catch (error) {
    console.error('Fast streaming setup error:', error);
    
    if (!res.headersSent) {
      res.status(500).json({
        success: false,
        error: error.message
      });
    } else {
      res.write(`data: ${JSON.stringify({
        type: 'error',
        error: error.message,
        timestamp: Date.now()
      })}\n\n`);
      res.end();
    }
  }
});

/**
 * @route POST /api/ai/ultra-fast-chat-completion-stream
 * @desc Get ultra-fast streaming completion with maximum optimization
 * @access Private
 */
router.post('/ultra-fast-chat-completion-stream', authenticateUser, async (req, res) => {
  const startTime = Date.now();
  
  try {
    const { messages, temperature = 0.7, model = null } = req.body;
    const userId = req.user.id;

    if (!userId) {
      return res.status(401).json({
        success: false,
        error: 'User not authenticated'
      });
    }

    if (!messages || !Array.isArray(messages)) {
      return res.status(400).json({
        success: false,
        error: 'Messages array is required'
      });
    }

    if (!streamingAIService.isAnyProviderAvailable()) {
      return res.status(503).json({
        success: false,
        error: 'No AI provider available'
      });
    }

    // ULTRA-OPTIMIZATION: Set maximum performance headers
    res.setHeader('Content-Type', 'text/event-stream');
    res.setHeader('Cache-Control', 'no-cache, no-store, must-revalidate');
    res.setHeader('Pragma', 'no-cache');
    res.setHeader('Expires', '0');
    res.setHeader('Connection', 'keep-alive');
    res.setHeader('Access-Control-Allow-Origin', '*');
    res.setHeader('Access-Control-Allow-Headers', 'Cache-Control, Authorization, Content-Type');
    res.setHeader('Access-Control-Allow-Methods', 'POST, OPTIONS');
    res.setHeader('X-Accel-Buffering', 'no'); // Disable nginx buffering
    res.setHeader('Transfer-Encoding', 'chunked');

    // Send minimal initial connection event
    res.write(`data: ${JSON.stringify({ type: 'connected' })}\n\n`);

    try {
      let totalChunks = 0;
      let totalContent = '';
      
      // ULTRA-OPTIMIZATION: Stream with absolute minimal overhead
      for await (const chunk of streamingAIService.getStreamingCompletion(messages, temperature, model)) {
        totalChunks++;
        totalContent = chunk.fullContent || totalContent;
        
        // ULTRA-OPTIMIZATION: Send only delta content for maximum speed
        if (chunk.content) {
          res.write(`data: ${JSON.stringify({
            c: chunk.content, // Compressed key
            i: totalChunks,   // Compressed key
            d: chunk.isComplete // Compressed key
          })}\n\n`);
        }
        
        // ULTRA-OPTIMIZATION: Force flush on every chunk
        if (res.flush) {
          res.flush();
        }
        
        if (chunk.isComplete) {
          break;
        }
      }

      // Send minimal completion event
      const processingTime = Date.now() - startTime;
      res.write(`data: ${JSON.stringify({
        type: 'done',
        content: totalContent,
        chunks: totalChunks,
        time: processingTime,
        rate: Math.round(totalChunks / (processingTime / 1000))
      })}\n\n`);

    } catch (streamError) {
      console.error('Ultra-fast streaming error:', streamError);
      res.write(`data: ${JSON.stringify({
        type: 'error',
        msg: streamError.message
      })}\n\n`);
    }

    // Send minimal end event
    res.write(`data: ${JSON.stringify({ type: 'end' })}\n\n`);
    res.end();

  } catch (error) {
    console.error('Ultra-fast streaming setup error:', error);
    
    if (!res.headersSent) {
      res.status(500).json({
        success: false,
        error: error.message
      });
    } else {
      res.write(`data: ${JSON.stringify({
        type: 'error',
        msg: error.message
      })}\n\n`);
      res.end();
    }
  }
});

/**
 * @route POST /api/ai/health-fast-stream
 * @desc Get fast streaming for health-specific queries
 * @access Private
 */
router.post('/health-fast-stream', authenticateUser, async (req, res) => {
  const startTime = Date.now();
  
  try {
    const { messages, temperature = 0.3, model = null } = req.body;
    const userId = req.user.id;

    if (!userId) {
      return res.status(401).json({
        success: false,
        error: 'User not authenticated'
      });
    }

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
        error: 'No AI provider available'
      });
    }

    // Set optimized headers for health streaming
    res.setHeader('Content-Type', 'text/event-stream');
    res.setHeader('Cache-Control', 'no-cache, no-transform');
    res.setHeader('Connection', 'keep-alive');
    res.setHeader('Access-Control-Allow-Origin', '*');
    res.setHeader('Access-Control-Allow-Headers', 'Cache-Control, Authorization, Content-Type');
    res.setHeader('X-Accel-Buffering', 'no');

    // Send initial connection event
    res.write(`data: ${JSON.stringify({
      type: 'connected',
      service: 'health-ai',
      timestamp: Date.now()
    })}\n\n`);

    try {
      let totalChunks = 0;
      let totalContent = '';
      
      // Stream health AI response
      for await (const chunk of streamingAIService.getStreamingCompletion(enhancedMessages, temperature, model)) {
        totalChunks++;
        totalContent = chunk.fullContent || totalContent;
        
        // Send health-specific chunk data
        const chunkData = {
          type: 'health-chunk',
          content: chunk.content,
          fullContent: chunk.fullContent,
          isComplete: chunk.isComplete,
          provider: chunk.provider,
          model: chunk.model,
          chunkIndex: totalChunks,
          timestamp: Date.now()
        };
        
        res.write(`data: ${JSON.stringify(chunkData)}\n\n`);
        
        // Flush for immediate delivery
        if (res.flush) {
          res.flush();
        }
        
        if (chunk.isComplete) {
          break;
        }
      }

      // Send completion event with health-specific metrics
      const processingTime = Date.now() - startTime;
      res.write(`data: ${JSON.stringify({
        type: 'health-completion',
        fullContent: totalContent,
        totalChunks: totalChunks,
        processingTime: processingTime,
        chunksPerSecond: Math.round(totalChunks / (processingTime / 1000)),
        service: 'health-ai',
        timestamp: Date.now()
      })}\n\n`);

    } catch (streamError) {
      console.error('Health fast streaming error:', streamError);
      res.write(`data: ${JSON.stringify({
        type: 'error',
        error: streamError.message,
        service: 'health-ai',
        timestamp: Date.now()
      })}\n\n`);
    }

    // Send end event
    res.write(`data: ${JSON.stringify({
      type: 'end',
      message: 'Health AI stream completed',
      service: 'health-ai',
      timestamp: Date.now()
    })}\n\n`);

    res.end();

  } catch (error) {
    console.error('Health fast streaming setup error:', error);
    
    if (!res.headersSent) {
      res.status(500).json({
        success: false,
        error: error.message
      });
    } else {
      res.write(`data: ${JSON.stringify({
        type: 'error',
        error: error.message,
        service: 'health-ai',
        timestamp: Date.now()
      })}\n\n`);
      res.end();
    }
  }
});

module.exports = router;
