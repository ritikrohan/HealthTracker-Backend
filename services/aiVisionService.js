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
  async convertPDFToImages(pdfBuffer) {
    try {
      // For now, we'll use a simple approach with pdf-parse
      // In production, you might want to use pdf-poppler or similar
      const data = await pdf(pdfBuffer);
      
      // Create a placeholder image for PDF content
      // In a real implementation, you'd convert PDF pages to images
      const placeholderImage = await this.createTextImage(data.text);
      
      return [placeholderImage];
    } catch (error) {
      console.error('PDF conversion error:', error);
      throw new Error(`Failed to convert PDF to images: ${error.message}`);
    }
  }

  /**
   * Create a text-based image from PDF content
   * @param {string} text - PDF text content
   * @returns {Promise<string>} Base64 encoded image
   */
  async createTextImage(text) {
    try {
      // For now, return a simple placeholder image
      // In production, you might want to use a different approach
      // or implement a proper text-to-image conversion
      return 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==';
    } catch (error) {
      console.error('Text image creation error:', error);
      // Return a simple 1x1 pixel as fallback
      return 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==';
    }
  }

  /**
   * Process image with AI vision
   * @param {string} base64Image - Base64 encoded image
   * @param {string} mimeType - MIME type of the image
   * @param {string} fileName - Original file name
   * @returns {Promise<Object>} AI analysis results
   */
  async analyzeImageWithAI(base64Image, mimeType, fileName) {
    const provider = this.getAvailableProvider();
    
    switch (provider) {
      case 'openai':
        return await this.analyzeWithOpenAI(base64Image, mimeType, fileName);
      case 'anthropic':
        return await this.analyzeWithAnthropic(base64Image, mimeType, fileName);
      case 'google':
        return await this.analyzeWithGoogle(base64Image, mimeType, fileName);
      default:
        throw new Error('No AI provider available');
    }
  }

  /**
   * Analyze image with OpenAI Vision
   */
  async analyzeWithOpenAI(base64Image, mimeType, fileName) {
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
              text: `Analyze this health document: ${fileName}`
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
   * Analyze image with Anthropic Claude
   */
  async analyzeWithAnthropic(base64Image, mimeType, fileName) {
    if (!this.anthropic) {
      throw new Error('Anthropic client not initialized');
    }

    const response = await this.anthropic.messages.create({
      model: 'claude-3-5-sonnet-20241022',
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
  async analyzeWithGoogle(base64Image, mimeType, fileName) {
    if (!this.google) {
      throw new Error('Google client not initialized');
    }

    const model = this.google.getGenerativeModel({ model: 'gemini-1.5-pro' });

    const prompt = `You are a medical AI assistant specialized in analyzing health documents. 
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
    
    Analyze this health document: ${fileName}`;

    const imagePart = {
      inlineData: {
        data: base64Image,
        mimeType: mimeType
      }
    };

    const result = await model.generateContent([prompt, imagePart]);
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
