const OpenAI = require('openai');
const Anthropic = require('@anthropic-ai/sdk');
const { GoogleGenerativeAI } = require('@google/generative-ai');

class StreamingAIService {
  constructor() {
    this.openai = null;
    this.anthropic = null;
    this.google = null;
    this.initializeClients();
  }

  initializeClients() {
    // Initialize OpenAI
    if (process.env.OPENAI_API_KEY) {
      this.openai = new OpenAI({
        apiKey: process.env.OPENAI_API_KEY,
      });
    }

    // Initialize Anthropic
    if (process.env.ANTHROPIC_API_KEY) {
      this.anthropic = new Anthropic({
        apiKey: process.env.ANTHROPIC_API_KEY,
      });
    }

    // Initialize Google Gemini
    if (process.env.GOOGLE_API_KEY) {
      this.google = new GoogleGenerativeAI(process.env.GOOGLE_API_KEY);
    }
  }

  /**
   * Get streaming completion from OpenAI
   * @param {Array} messages - Array of message objects
   * @param {number} temperature - Temperature for response generation
   * @param {string} model - Model to use
   * @returns {AsyncGenerator} Streaming response chunks
   */
  async* getOpenAIStreamingCompletion(messages, temperature = 0.7, model = 'gpt-4o') {
    try {
      if (!this.openai) {
        throw new Error('OpenAI client not initialized');
      }

      const stream = await this.openai.chat.completions.create({
        model,
        messages,
        temperature,
        stream: true,
        max_tokens: 4000
      });

      let fullContent = '';
      
      for await (const chunk of stream) {
        const content = chunk.choices[0]?.delta?.content || '';
        if (content) {
          fullContent += content;
          yield {
            content: content,
            isComplete: false,
            provider: 'openai',
            model: model
          };
        }
      }

      // Send final completion signal
      yield {
        content: '',
        isComplete: true,
        provider: 'openai',
        model: model,
        fullContent: fullContent
      };

    } catch (error) {
      throw new Error(`OpenAI streaming failed: ${error.message}`);
    }
  }

  /**
   * Get streaming completion from Anthropic Claude
   * @param {Array} messages - Array of message objects
   * @param {number} temperature - Temperature for response generation
   * @param {string} model - Model to use
   * @returns {AsyncGenerator} Streaming response chunks
   */
  async* getAnthropicStreamingCompletion(messages, temperature = 0.7, model = 'claude-3-5-sonnet-20241022') {
    try {
      if (!this.anthropic) {
        throw new Error('Anthropic client not initialized');
      }

      // Convert messages to Anthropic format
      const systemMessage = messages.find(m => m.role === 'system');
      const conversationMessages = messages.filter(m => m.role !== 'system');

      const stream = await this.anthropic.messages.create({
        model,
        max_tokens: 4000,
        temperature,
        system: systemMessage?.content || '',
        messages: conversationMessages,
        stream: true
      });

      let fullContent = '';

      for await (const chunk of stream) {
        if (chunk.type === 'content_block_delta' && chunk.delta?.text) {
          const content = chunk.delta.text;
          fullContent += content;
          yield {
            content: content,
            isComplete: false,
            provider: 'anthropic',
            model: model
          };
        }
      }

      // Send final completion signal
      yield {
        content: '',
        isComplete: true,
        provider: 'anthropic',
        model: model,
        fullContent: fullContent
      };

    } catch (error) {
      throw new Error(`Anthropic streaming failed: ${error.message}`);
    }
  }

  /**
   * Get streaming completion from Google Gemini
   * @param {Array} messages - Array of message objects
   * @param {number} temperature - Temperature for response generation
   * @param {string} model - Model to use
   * @returns {AsyncGenerator} Streaming response chunks
   */
  async* getGoogleStreamingCompletion(messages, temperature = 0.7, model = 'gemini-1.5-pro') {
    try {
      if (!this.google) {
        throw new Error('Google client not initialized');
      }

      const geminiModel = this.google.getGenerativeModel({ 
        model,
        generationConfig: {
          temperature,
          maxOutputTokens: 4000
        }
      });

      // Convert messages to Gemini format
      const prompt = messages.map(m => {
        if (m.role === 'system') {
          return `System: ${m.content}`;
        } else if (m.role === 'user') {
          return `User: ${m.content}`;
        } else if (m.role === 'assistant') {
          return `Assistant: ${m.content}`;
        }
        return m.content;
      }).join('\n\n');

      const result = await geminiModel.generateContentStream(prompt);
      let fullContent = '';

      for await (const chunk of result.stream) {
        const content = chunk.text();
        if (content) {
          fullContent += content;
          yield {
            content: content,
            isComplete: false,
            provider: 'google',
            model: model
          };
        }
      }

      // Send final completion signal
      yield {
        content: '',
        isComplete: true,
        provider: 'google',
        model: model,
        fullContent: fullContent
      };

    } catch (error) {
      throw new Error(`Google streaming failed: ${error.message}`);
    }
  }

  /**
   * Get streaming completion from any available provider
   * @param {Array} messages - Array of message objects
   * @param {number} temperature - Temperature for response generation
   * @param {string} preferredModel - Preferred model to use
   * @returns {AsyncGenerator} Streaming response chunks
   */
  async* getStreamingCompletion(messages, temperature = 0.7, preferredModel = null) {
    const provider = this.getAvailableProvider();
    
    if (!provider) {
      throw new Error('No AI provider available');
    }

    let model = preferredModel;
    
    // Set default models based on provider
    if (!model) {
      switch (provider) {
        case 'openai':
          model = 'gpt-4o';
          break;
        case 'anthropic':
          model = 'claude-3-5-sonnet-20241022';
          break;
        case 'google':
          model = 'gemini-1.5-pro';
          break;
      }
    }

    switch (provider) {
      case 'openai':
        yield* this.getOpenAIStreamingCompletion(messages, temperature, model);
        break;
      case 'anthropic':
        yield* this.getAnthropicStreamingCompletion(messages, temperature, model);
        break;
      case 'google':
        yield* this.getGoogleStreamingCompletion(messages, temperature, model);
        break;
      default:
        throw new Error(`Unsupported provider: ${provider}`);
    }
  }

  /**
   * Get available AI provider
   */
  getAvailableProvider() {
    if (this.openai) return 'openai';
    if (this.anthropic) return 'anthropic';
    if (this.google) return 'google';
    return null;
  }

  /**
   * Check if any provider is available
   */
  isAnyProviderAvailable() {
    return !!(this.openai || this.anthropic || this.google);
  }

  /**
   * Get provider info
   */
  getProviderInfo() {
    return {
      openai: !!this.openai,
      anthropic: !!this.anthropic,
      google: !!this.google,
      available: this.isAnyProviderAvailable()
    };
  }

  /**
   * Get streaming completion from any available provider
   * @param {Array} messages - Array of message objects
   * @param {number} temperature - Temperature for response generation
   * @param {string} model - Model to use (optional, will use default)
   * @returns {AsyncGenerator} Streaming response chunks
   */
  async* getStreamingCompletion(messages, temperature = 0.7, model = null) {
    const provider = this.getAvailableProvider();
    
    if (!provider) {
      throw new Error('No AI provider available. Please check API keys.');
    }

    let streamGenerator;
    switch (provider) {
      case 'openai':
        streamGenerator = this.getOpenAIStreamingCompletion(messages, temperature, model);
        break;
      case 'anthropic':
        streamGenerator = this.getAnthropicStreamingCompletion(messages, temperature, model);
        break;
      case 'google':
        streamGenerator = this.getGoogleStreamingCompletion(messages, temperature, model);
        break;
      default:
        throw new Error('Unsupported AI provider');
    }

    let fullContent = '';
    for await (const chunk of streamGenerator) {
      if (chunk.content) {
        fullContent += chunk.content;
      }
      yield {
        ...chunk,
        fullContent: fullContent
      };
    }
  }
}

module.exports = new StreamingAIService();
