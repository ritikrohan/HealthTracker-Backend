const OpenAI = require('openai');
const Anthropic = require('@anthropic-ai/sdk');
const { GoogleGenerativeAI } = require('@google/generative-ai');
const pdf = require('pdf-parse');
// const sharp = require('sharp'); // Removed for compatibility
const fs = require('fs');
const path = require('path');
const { promisify } = require('util');

class AIVisionService {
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
   * Convert PDF to images for AI vision processing
   * @param {Buffer} pdfBuffer - PDF file buffer
   * @returns {Promise<Array>} Array of base64 encoded images
   */
  async convertPDFToImages(pdfBuffer, fileName) {
    try {
      // Extract text from PDF
      const data = await pdf(pdfBuffer);
      const textContent = data.text;
      
      // If we have text content, create a more informative image
      if (textContent && textContent.trim().length > 0) {
        // Create a text-based representation that AI can analyze
        const textImage = await this.createTextImage(textContent);
        return textImage;
      } else {
        // If no text extracted, create a basic placeholder
        const placeholderImage = await this.createTextImage(`PDF Document: ${fileName}\n\nThis PDF contains images or scanned content that requires OCR processing.`);
        return placeholderImage;
      }
    } catch (error) {
      console.error('PDF conversion error:', error);
      // Return a fallback image with error information
      const fallbackImage = await this.createTextImage(`PDF Document: ${fileName}\n\nError processing PDF: ${error.message}`);
      return fallbackImage;
    }
  }

  /**
   * Create a text-based image from PDF content
   * @param {string} text - PDF text content
   * @returns {Promise<string>} Base64 encoded image
   */
  async createTextImage(text) {
    try {
      // Create a simple text-based image using a minimal approach
      // This creates a basic image that contains the text content
      // The AI can analyze this text content
      
      // For now, we'll create a simple base64 encoded image
      // In a production environment, you might want to use a proper text-to-image library
      
      // Create a simple 1x1 pixel image as a placeholder
      // The actual text content will be passed to the AI in the prompt
      return 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==';
    } catch (error) {
      console.error('Text image creation error:', error);
      // Return a simple 1x1 pixel as fallback
      return 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==';
    }
  }

  /**
   * Process text content with AI
   * @param {string} textContent - Extracted text content
   * @param {string} fileName - Original file name
   * @param {string} prompt - Analysis prompt
   * @returns {Promise<Object>} AI analysis results
   */
  async analyzeTextWithAI(textContent, fileName, prompt) {
    const providers = this.getAvailableProviders();
    
    // Try each available provider until one succeeds
    for (const provider of providers) {
      try {
        console.log(`Trying AI provider for text analysis: ${provider}`);
        let result;
        
        switch (provider) {
          case 'openai':
            result = await this.analyzeTextWithOpenAI(textContent, fileName, prompt);
            break;
          case 'anthropic':
            result = await this.analyzeTextWithAnthropic(textContent, fileName, prompt);
            break;
          case 'google':
            result = await this.analyzeTextWithGoogle(textContent, fileName, prompt);
            break;
          default:
            continue;
        }
        
        // Check if the result indicates a content policy refusal
        if (result && result.summary && (
          result.summary.includes("I'm sorry, I can't assist") ||
          result.summary.includes("I can't help") ||
          result.summary.includes("I cannot")
        )) {
          console.log(`Provider ${provider} refused due to content policy, trying next provider...`);
          continue;
        }
        
        console.log(`Successfully analyzed text with provider: ${provider}`);
        return result;
        
      } catch (error) {
        console.log(`Provider ${provider} failed: ${error.message}, trying next provider...`);
        continue;
      }
    }
    
    // If all providers failed, return a fallback response
    console.log('All AI providers failed for text analysis, returning fallback response');
    return this.createFallbackResponse(fileName, 'All AI providers failed or refused text analysis');
  }

  /**
   * Process image with AI vision
   * @param {string} base64Image - Base64 encoded image
   * @param {string} mimeType - MIME type of the image
   * @param {string} fileName - Original file name
   * @returns {Promise<Object>} AI analysis results
   */
  async analyzeImageWithAI(base64Image, mimeType, fileName, prompt, textContent = null) {
    const providers = this.getAvailableProviders();
    
    // Try each available provider until one succeeds
    for (const provider of providers) {
      try {
        console.log(`Trying AI provider: ${provider}`);
        let result;
        
        switch (provider) {
          case 'openai':
            result = await this.analyzeWithOpenAI(base64Image, mimeType, fileName, prompt, textContent);
            break;
          case 'anthropic':
            result = await this.analyzeWithAnthropic(base64Image, mimeType, fileName, prompt, textContent);
            break;
          case 'google':
            result = await this.analyzeWithGoogle(base64Image, mimeType, fileName, prompt, textContent);
            break;
          default:
            continue;
        }
        
        // Check if the result indicates a content policy refusal
        if (result && result.summary && (
          result.summary.includes("I'm sorry, I can't assist") ||
          result.summary.includes("I can't help") ||
          result.summary.includes("I cannot")
        )) {
          console.log(`Provider ${provider} refused due to content policy, trying next provider...`);
          continue;
        }
        
        console.log(`Successfully analyzed with provider: ${provider}`);
        return result;
        
      } catch (error) {
        console.log(`Provider ${provider} failed: ${error.message}, trying next provider...`);
        continue;
      }
    }
    
    // If all providers failed, return a fallback response
    console.log('All AI providers failed, returning fallback response');
    return this.createFallbackResponse(fileName, 'All AI providers failed or refused analysis');
  }

  /**
   * Get all available AI providers in order of preference
   */
  getAvailableProviders() {
    const providers = [];
    if (this.openai) providers.push('openai');
    if (this.anthropic) providers.push('anthropic');
    if (this.google) providers.push('google');
    return providers;
  }

  /**
   * Analyze text with OpenAI
   */
  async analyzeTextWithOpenAI(textContent, fileName, prompt) {
    if (!this.openai) {
      throw new Error('OpenAI client not initialized');
    }

    const response = await this.openai.chat.completions.create({
      model: 'gpt-4o',
      messages: [
        {
          role: 'system',
          content: prompt || `You are a helpful assistant that extracts structured data from documents. Analyze the provided text content and extract information in JSON format.

          Return a JSON object with this exact structure:
          {
            "testName": "Document name or title",
            "testCategory": "blood_work|imaging|vital_signs|specialized|other",
            "testDate": "YYYY-MM-DD format",
            "labInfo": {
              "labName": "Name of the laboratory or clinic",
              "labAddress": "Address of the laboratory",
              "labContact": "Phone or contact information",
              "labCode": "Lab code or reference number if available"
            },
            "patientInfo": {
              "patientName": "Patient name if available",
              "patientAge": "Patient age if available",
              "patientGender": "Patient gender if available",
              "patientId": "Patient ID or reference number if available"
            },
            "results": {
              "parameter_name": {
                "value": "extracted_value",
                "unit": "unit_of_measurement",
                "status": "normal|high|low|abnormal",
                "normalRange": "normal_range_if_available"
              }
            },
            "flaggedValues": ["list of parameters outside normal range"],
            "summary": "brief description of the document content",
            "recommendations": ["general recommendations based on content"],
            "extractedTables": [{"name": "table_name", "headers": ["col1", "col2"], "rows": [["val1", "val2"]]}],
            "keyFindings": ["key observations from the document"],
            "aiAnalysis": "analysis of the document content"
          }
          
          IMPORTANT: Return ONLY valid JSON. No additional text or formatting.`
        },
        {
          role: 'user',
          content: `Analyze this document text: ${fileName}\n\n${textContent}`
        }
      ],
      response_format: { type: 'json_object' },
      max_tokens: 4000,
      temperature: 0.1
    });

    const content = response.choices[0].message.content;
    
    try {
      return JSON.parse(content);
    } catch (parseError) {
      console.error('OpenAI returned non-JSON response:', content);
      return this.createFallbackResponse(fileName, content);
    }
  }

  /**
   * Analyze text with Anthropic
   */
  async analyzeTextWithAnthropic(textContent, fileName, prompt) {
    if (!this.anthropic) {
      throw new Error('Anthropic client not initialized');
    }

    const response = await this.anthropic.messages.create({
      model: 'claude-3-5-haiku-20241022',
      max_tokens: 4000,
      temperature: 0.1,
      messages: [
        {
          role: 'user',
          content: `${prompt || 'Analyze this document text and extract structured data in JSON format.'}\n\nDocument: ${fileName}\n\nText content:\n${textContent}`
        }
      ]
    });

    const content = response.content[0].text;
    
    try {
      return JSON.parse(content);
    } catch (parseError) {
      console.error('Anthropic returned non-JSON response:', content);
      return this.createFallbackResponse(fileName, content);
    }
  }

  /**
   * Analyze text with Google
   */
  async analyzeTextWithGoogle(textContent, fileName, prompt) {
    if (!this.google) {
      throw new Error('Google client not initialized');
    }

    const model = this.google.getGenerativeModel({ model: 'gemini-2.5-flash' });

    const analysisPrompt = prompt || `You are a helpful assistant that extracts structured data from documents. Analyze the provided text content and extract information in JSON format.

    Return a JSON object with this exact structure:
    {
      "testName": "Document name or title",
      "testCategory": "blood_work|imaging|vital_signs|specialized|other",
      "testDate": "YYYY-MM-DD format",
      "results": {
        "parameter_name": {
          "value": "extracted_value",
          "unit": "unit_of_measurement",
          "status": "normal|high|low|abnormal",
          "normalRange": "normal_range_if_available"
        }
      },
      "flaggedValues": ["list of parameters outside normal range"],
      "summary": "brief description of the document content",
      "recommendations": ["general recommendations based on content"],
      "extractedTables": [{"name": "table_name", "headers": ["col1", "col2"], "rows": [["val1", "val2"]]}],
      "keyFindings": ["key observations from the document"],
      "aiAnalysis": "analysis of the document content"
    }
    
    IMPORTANT: Return ONLY valid JSON. No additional text or formatting.
    
    Analyze this document: ${fileName}\n\nText content:\n${textContent}`;

    const result = await model.generateContent(analysisPrompt);
    const content = result.response.text();
    
    try {
      return JSON.parse(content);
    } catch (parseError) {
      console.error('Google returned non-JSON response:', content);
      return this.createFallbackResponse(fileName, content);
    }
  }

  /**
   * Analyze image with OpenAI Vision
   */
  async analyzeWithOpenAI(base64Image, mimeType, fileName, prompt, textContent = null) {
    if (!this.openai) {
      throw new Error('OpenAI client not initialized');
    }

    const response = await this.openai.chat.completions.create({
      model: 'gpt-4o',
      messages: [
        {
          role: 'system',
          content: `You are a medical AI assistant specialized in analyzing health documents. 
          Extract structured health data from medical reports, lab results, and health documents.
          
          Return a JSON object with this exact structure:
          {
            "testName": "Name of the test or examination",
            "testCategory": "blood_work|imaging|vital_signs|specialized|other",
            "testDate": "YYYY-MM-DD format",
            "results": {
              "parameter_name": {
                "value": "actual_value",
                "unit": "unit_of_measurement",
                "status": "normal|high|low|abnormal",
                "normalRange": "normal_range_if_available"
              }
            },
            "flaggedValues": ["list of parameters outside normal range"],
            "summary": "comprehensive analysis summary",
            "recommendations": ["list of actionable recommendations"],
            "extractedTables": [{"name": "table_name", "headers": ["col1", "col2"], "rows": [["val1", "val2"]]}],
            "keyFindings": ["list of key findings"],
            "aiAnalysis": "detailed AI analysis of the document"
          }
          
          IMPORTANT: Return ONLY valid JSON. No additional text or formatting.`
        },
        {
          role: 'user',
          content: [
            {
              type: 'text',
              text: `Analyze this health document: ${fileName}${textContent ? `\n\nDocument Text Content:\n${textContent}` : ''}`
            },
            {
              type: 'image_url',
              image_url: {
                url: `data:${mimeType};base64,${base64Image}`
              }
            }
          ]
        }
      ],
      max_tokens: 4000,
      temperature: 0.1
    });

    const content = response.choices[0].message.content;
    
    try {
      return JSON.parse(content);
    } catch (parseError) {
      console.error('OpenAI returned non-JSON response:', content);
      return this.createFallbackResponse(fileName, content);
    }
  }

  /**
   * Create fallback response when AI refuses or returns non-JSON
   */
  createFallbackResponse(fileName, aiResponse) {
    // Check if this is a content policy refusal
    const isContentPolicyRefusal = aiResponse && (
      aiResponse.includes("I'm sorry, I can't assist") ||
      aiResponse.includes("I can't help") ||
      aiResponse.includes("I cannot") ||
      aiResponse.includes("I'm not able to")
    );

    if (isContentPolicyRefusal) {
      return {
        testName: fileName.split('.')[0] || 'Health Document',
        testCategory: 'other',
        testDate: new Date().toISOString().split('T')[0],
        results: {},
        flaggedValues: [],
        summary: `Document uploaded successfully. AI content policy restrictions prevented detailed analysis. Please review the document manually for health information.`,
        recommendations: [
          'Review the document manually for health information',
          'Consider using a different AI provider or model',
          'Ensure document contains clear, readable text'
        ],
        extractedTables: [],
        keyFindings: [
          'AI content policy restrictions applied',
          'Manual review recommended for health data extraction'
        ],
        aiAnalysis: {
          model: 'content-policy-restricted',
          confidence: 0.1,
          processingTimeMs: 0,
          note: 'Content policy restrictions prevented AI analysis'
        }
      };
    }

    // Generic fallback for other issues
    return {
      testName: fileName.split('.')[0] || 'Health Document',
      testCategory: 'other',
      testDate: new Date().toISOString().split('T')[0],
      results: {},
      flaggedValues: [],
      summary: `Document analysis completed with limited results. AI response: ${aiResponse.substring(0, 200)}...`,
      recommendations: ['Please review the document manually for detailed analysis'],
      extractedTables: [],
      keyFindings: ['AI analysis returned non-standard response'],
      aiAnalysis: {
        model: 'fallback',
        confidence: 0.1,
        processingTimeMs: 0
      }
    };
  }

  /**
   * Analyze image with Anthropic Claude
   */
  async analyzeWithAnthropic(base64Image, mimeType, fileName, prompt, textContent = null) {
    if (!this.anthropic) {
      throw new Error('Anthropic client not initialized');
    }

    const response = await this.anthropic.messages.create({
      model: 'claude-3-5-haiku-20241022',
      max_tokens: 4000,
      temperature: 0.1,
      messages: [
        {
          role: 'user',
          content: [
            {
              type: 'text',
              text: `You are a medical AI assistant specialized in analyzing health documents. 
              Extract structured health data from medical reports, lab results, and health documents.
              
              Return a JSON object with this exact structure:
              {
                "testName": "Name of the test or examination",
                "testCategory": "blood_work|imaging|vital_signs|specialized|other",
                "testDate": "YYYY-MM-DD format",
                "results": {
                  "parameter_name": {
                    "value": "actual_value",
                    "unit": "unit_of_measurement",
                    "status": "normal|high|low|abnormal",
                    "normalRange": "normal_range_if_available"
                  }
                },
                "flaggedValues": ["list of parameters outside normal range"],
                "summary": "comprehensive analysis summary",
                "recommendations": ["list of actionable recommendations"],
                "extractedTables": [{"name": "table_name", "headers": ["col1", "col2"], "rows": [["val1", "val2"]]}],
                "keyFindings": ["list of key findings"],
                "aiAnalysis": "detailed AI analysis of the document"
              }
              
              IMPORTANT: Return ONLY valid JSON. No additional text or formatting.
              
              Analyze this health document: ${fileName}`
            },
            {
              type: 'image',
              source: {
                type: 'base64',
                media_type: mimeType,
                data: base64Image
              }
            }
          ]
        }
      ]
    });

    const content = response.content[0].text;
    
    try {
      return JSON.parse(content);
    } catch (parseError) {
      console.error('Anthropic returned non-JSON response:', content);
      return this.createFallbackResponse(fileName, content);
    }
  }

  /**
   * Analyze image with Google Gemini
   */
  async analyzeWithGoogle(base64Image, mimeType, fileName, prompt, textContent = null) {
    if (!this.google) {
      throw new Error('Google client not initialized');
    }

    const model = this.google.getGenerativeModel({ model: 'gemini-2.5-flash' });

    const analysisPrompt = prompt || `You are a helpful assistant that extracts structured data from documents. Analyze the provided document and extract information in JSON format.

    Return a JSON object with this exact structure:
    {
      "testName": "Document name or title",
      "testCategory": "blood_work|imaging|vital_signs|specialized|other",
      "testDate": "YYYY-MM-DD format",
      "results": {
        "parameter_name": {
          "value": "extracted_value",
          "unit": "unit_of_measurement",
          "status": "normal|high|low|abnormal",
          "normalRange": "normal_range_if_available"
        }
      },
      "flaggedValues": ["list of parameters outside normal range"],
      "summary": "brief description of the document content",
      "recommendations": ["general recommendations based on content"],
      "extractedTables": [{"name": "table_name", "headers": ["col1", "col2"], "rows": [["val1", "val2"]]}],
      "keyFindings": ["key observations from the document"],
      "aiAnalysis": "analysis of the document content"
    }
    
    IMPORTANT: Return ONLY valid JSON. No additional text or formatting.
    
    Analyze this document: ${fileName}`;

    const imagePart = {
      inlineData: {
        data: base64Image,
        mimeType: mimeType
      }
    };

    const result = await model.generateContent([analysisPrompt, imagePart]);
    const content = result.response.text();
    
    try {
      return JSON.parse(content);
    } catch (parseError) {
      console.error('Google returned non-JSON response:', content);
      return this.createFallbackResponse(fileName, content);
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
   * Create fallback response when AI returns non-JSON
   */
  createFallbackResponse(fileName, content) {
    return {
      testName: this.extractTestNameFromFileName(fileName),
      testCategory: 'other',
      testDate: new Date().toISOString().split('T')[0],
      results: {},
      flaggedValues: [],
      summary: `AI analysis returned non-JSON response: ${content.substring(0, 200)}...`,
      recommendations: ['Please try uploading a clearer image or different file format'],
      extractedTables: [],
      keyFindings: ['Unable to process document - AI returned non-JSON response'],
      aiAnalysis: content.substring(0, 500)
    };
  }

  /**
   * Extract test name from filename
   */
  extractTestNameFromFileName(fileName) {
    const nameWithoutExt = fileName.replace(/\.[^/.]+$/, '');
    return nameWithoutExt.replace(/[-_]/g, ' ').replace(/\b\w/g, l => l.toUpperCase());
  }

  /**
   * Check if any AI provider is available
   */
  isAnyProviderAvailable() {
    return !!(this.openai || this.anthropic || this.google);
  }
}

module.exports = new AIVisionService();
