const express = require('express');
const multer = require('multer');
const router = express.Router();
const { authenticateUser } = require('../middleware/auth');
const { supabase } = require('../config/supabase');
const aiVisionService = require('../services/aiVisionService');
const pdf = require('pdf-parse');

// Helper function to create structured tables from AI data
const createHealthTable = (extractedData) => {
  const tables = [];
  if (Object.keys(extractedData.results || {}).length > 0) {
    tables.push({
      name: 'Health Parameters',
      headers: ['Parameter', 'Value', 'Unit', 'Status', 'Normal Range'],
      rows: Object.entries(extractedData.results).map(([param, data]) => [
        param,
        data.value,
        data.unit,
        data.status,
        extractedData.normalRanges?.[param]?.range || 'N/A'
      ])
    });
  }
  if (extractedData.flaggedValues && extractedData.flaggedValues.length > 0) {
    tables.push({
      name: 'Flagged Values',
      headers: ['Parameter', 'Value', 'Status', 'Recommendation'],
      rows: extractedData.flaggedValues.map(flagged => {
        const parts = flagged.split(': ');
        const param = parts[0];
        const value = parts[1];
        const status = parts[2];
        return [
          param,
          value,
          status,
          'Consult healthcare provider'
        ];
      })
    });
  }
  return tables;
};

// Configure multer for file uploads
const upload = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: 10 * 1024 * 1024, // 10MB limit
  },
  fileFilter: (req, file, cb) => {
    const allowedTypes = ['application/pdf', 'image/jpeg', 'image/png', 'image/jpg'];
    if (allowedTypes.includes(file.mimetype)) {
      cb(null, true);
    } else {
      cb(new Error('Invalid file type. Only PDF and images are allowed.'), false);
    }
  }
});

/**
 * @route POST /api/health-documents/upload
 * @desc Upload and process health document
 * @access Private
 */
router.post('/upload', authenticateUser, upload.single('file'), async (req, res) => {
  try {
    const { documentType = 'other' } = req.body;
    const file = req.file;
    const userId = req.user.id;

    if (!file) {
      return res.status(400).json({
        success: false,
        error: 'No file provided'
      });
    }

    // Validate file type
    const allowedTypes = ['application/pdf', 'image/jpeg', 'image/png', 'image/jpg'];
    if (!allowedTypes.includes(file.mimetype)) {
      return res.status(400).json({
        success: false,
        error: 'Invalid file type. Only PDF and images are allowed.'
      });
    }

    // Ensure user exists in users table
    const { data: existingUser, error: userCheckError } = await supabase
      .from('users')
      .select('id')
      .eq('id', userId)
      .single();

    if (userCheckError && userCheckError.code === 'PGRST116') {
      // User doesn't exist, create them
      const { error: userCreateError } = await supabase
        .from('users')
        .insert({
          id: userId,
          email: req.user.email,
          full_name: req.user.user_metadata?.full_name || req.user.email?.split('@')[0] || 'User',
          created_at: new Date().toISOString(),
          updated_at: new Date().toISOString()
        });

      if (userCreateError) {
        console.error('Failed to create user record:', userCreateError);
        return res.status(500).json({ error: 'Failed to create user record', details: userCreateError.message });
      }
    } else if (userCheckError) {
      console.error('Error checking user existence:', userCheckError);
      return res.status(500).json({ error: 'Failed to verify user', details: userCheckError.message });
    }

    // Upload file to Supabase Storage
    const fileExt = file.originalname.split('.').pop();
    const fileName = `${userId}/${Date.now()}.${fileExt}`;
    
    const { data: uploadData, error: uploadError } = await supabase.storage
      .from('health-documents')
      .upload(fileName, file.buffer, {
        contentType: file.mimetype
      });

    if (uploadError) {
      console.error('Upload error:', uploadError);
      return res.status(500).json({
        success: false,
        error: 'Failed to upload file'
      });
    }

    // Get public URL
    const { data: { publicUrl } } = supabase.storage
      .from('health-documents')
      .getPublicUrl(fileName);

    // Save document record to database
    const { data: documentData, error: documentError } = await supabase
      .from('health_documents')
      .insert({
        user_id: userId,
        file_name: file.originalname,
        file_url: publicUrl,
        file_type: file.mimetype,
        file_size: file.size,
        document_type: documentType,
        status: 'uploaded'
      })
      .select()
      .single();

    if (documentError) {
      console.error('Database error:', documentError);
      return res.status(500).json({
        success: false,
        error: 'Failed to save document record'
      });
    }

    res.json({
      success: true,
      documentId: documentData.id,
      message: 'Document uploaded successfully',
      data: {
        id: documentData.id,
        fileName: file.originalname,
        fileUrl: publicUrl,
        fileType: file.mimetype,
        fileSize: file.size,
        documentType: documentType,
        status: 'uploaded'
      }
    });

  } catch (error) {
    console.error('Upload error:', error);
    res.status(500).json({
      success: false,
      error: error.message || 'Upload failed'
    });
  }
});

/**
 * @route POST /api/health-documents/upload-and-analyze
 * @desc Upload and analyze document with AI vision in one step
 * @access Private
 */
router.post('/upload-and-analyze', authenticateUser, upload.single('file'), async (req, res) => {
  try {
    const { user } = req;
    const { documentType } = req.body;
    const file = req.file;

    if (!file) {
      return res.status(400).json({ error: 'No file provided' });
    }

    const allowedTypes = ['application/pdf', 'image/jpeg', 'image/png', 'image/jpg'];
    if (!allowedTypes.includes(file.mimetype)) {
      return res.status(400).json({ error: 'Invalid file type. Only PDF and images are allowed.' });
    }

    const maxSize = 10 * 1024 * 1024; // 10MB
    if (file.size > maxSize) {
      return res.status(400).json({ error: 'File too large. Maximum size is 10MB.' });
    }

    // Check if AI vision service is available
    if (!aiVisionService.isAnyProviderAvailable()) {
      return res.status(503).json({
        success: false,
        error: 'AI vision service is not available. Please check API keys.'
      });
    }

    // Ensure user exists in users table
    const { data: existingUser, error: userCheckError } = await supabase
      .from('users')
      .select('id')
      .eq('id', user.id)
      .single();

    if (userCheckError && userCheckError.code === 'PGRST116') {
      // User doesn't exist, create them
      const { error: userCreateError } = await supabase
        .from('users')
        .insert({
          id: user.id,
          email: user.email,
          full_name: user.user_metadata?.full_name || user.email?.split('@')[0] || 'User',
          created_at: new Date().toISOString(),
          updated_at: new Date().toISOString()
        });

      if (userCreateError) {
        console.error('Failed to create user record:', userCreateError);
        return res.status(500).json({ error: 'Failed to create user record', details: userCreateError.message });
      }
    } else if (userCheckError) {
      console.error('Error checking user existence:', userCheckError);
      return res.status(500).json({ error: 'Failed to verify user', details: userCheckError.message });
    }

    // We don't store the file, just process it for analysis
    console.log(`Processing file: ${file.originalname} (${file.mimetype}, ${file.size} bytes)`);

    // Extract text from document for AI analysis
    let textContent = null;

    if (file.mimetype === 'application/pdf') {
      // Extract text from PDF
      const pdfData = await pdf(file.buffer);
      textContent = pdfData.text;
    } else {
      // For images, we'll use a placeholder since we're focusing on text extraction
      textContent = `Image file: ${file.originalname}. Please analyze the visual content of this image.`;
    }

    // Analyze with AI vision
    const aiAnalysisPrompt = `You are a helpful assistant that extracts structured data from documents. Your task is to analyze the provided document and extract information in a specific JSON format.

    IMPORTANT: You must return ONLY a valid JSON object. Do not include any other text or explanations.

    Please extract the following information from the document:
    - Any numerical values, measurements, or test results
    - Dates, names, and categories mentioned
    - Lab information (lab name, address, contact details)
    - Patient information (name, age, gender if available)
    - Organize this information into a structured format

    Return a JSON object with this exact structure:
    {
      "testName": "Document name or title",
      "testCategory": "blood_work|imaging|vital_signs|specialized|other",
      "testDate": "YYYY-MM-DD format or today's date if not found",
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
          "unit": "unit_if_available",
          "status": "normal|high|low|abnormal",
          "normalRange": "range_if_available"
        }
      },
      "flaggedValues": ["any values that appear abnormal"],
      "summary": "Brief description of what you can see in the document",
      "recommendations": ["general recommendations based on visible content"],
      "extractedTables": [
        {
          "name": "Table Name",
          "headers": ["Header 1", "Header 2"],
          "rows": [
            ["Row 1 Col 1", "Row 1 Col 2"],
            ["Row 2 Col 1", "Row 2 Col 2"]
          ]
        }
      ],
      "keyFindings": ["key observations from the document"],
      "aiAnalysis": {
        "model": "gpt-4o",
        "confidence": 0.95,
        "processingTimeMs": 1200
      }
    }`;

    const aiResult = await aiVisionService.analyzeTextWithAI(textContent, file.originalname, aiAnalysisPrompt);
    const healthTables = createHealthTable(aiResult);

    // No document to update since we're not storing files

    // Save health report (no document storage)
    const { data: reportData, error: reportError } = await supabase
      .from('health_reports')
      .insert({
        user_id: user.id,
        document_id: null, // No document stored
        test_name: aiResult.testName,
        test_category: aiResult.testCategory,
        test_date: aiResult.testDate,
        results: aiResult.results,
        ai_summary: aiResult.summary,
        normal_ranges: aiResult.normalRanges,
        flagged_values: aiResult.flaggedValues,
        recommendations: aiResult.recommendations,
        ai_analysis: aiResult.aiAnalysis,
        health_tables: healthTables,
        processing_method: 'AI Text Analysis',
        // Lab information
        lab_name: aiResult.labInfo?.labName || null,
        lab_address: aiResult.labInfo?.labAddress || null,
        lab_contact: aiResult.labInfo?.labContact || null,
        lab_code: aiResult.labInfo?.labCode || null,
        // Patient information
        patient_name: aiResult.patientInfo?.patientName || null,
        patient_age: aiResult.patientInfo?.patientAge || null,
        patient_gender: aiResult.patientInfo?.patientGender || null,
        patient_id: aiResult.patientInfo?.patientId || null
      })
      .select()
      .single();

    if (reportError) {
      console.error('Supabase health report insert error:', reportError);
      return res.status(500).json({ error: 'Failed to save health report', details: reportError.message });
    }

    res.status(200).json({
      success: true,
      message: 'Document analyzed successfully with AI text extraction',
      reportId: reportData.id,
      aiResult: aiResult,
      healthTables: healthTables
    });

  } catch (error) {
    console.error('Upload and analyze error:', error);
    res.status(500).json({ error: 'Internal server error', details: error.message });
  }
});

/**
 * @route POST /api/health-documents/analyze
 * @desc Analyze uploaded document with AI vision
 * @access Private
 */
router.post('/analyze', authenticateUser, async (req, res) => {
  try {
    const { documentId } = req.body;
    const userId = req.user.id;

    if (!documentId) {
      return res.status(400).json({
        success: false,
        error: 'Document ID is required'
      });
    }

    // Get document from database
    const { data: document, error: docError } = await supabase
      .from('health_documents')
      .select('*')
      .eq('id', documentId)
      .eq('user_id', userId)
      .single();

    if (docError || !document) {
      return res.status(404).json({
        success: false,
        error: 'Document not found'
      });
    }

    // Check if AI vision service is available
    if (!aiVisionService.isAnyProviderAvailable()) {
      return res.status(503).json({
        success: false,
        error: 'AI vision service is not available. Please check API keys.'
      });
    }

    // Download file from Supabase Storage
    const { data: fileData, error: downloadError } = await supabase.storage
      .from('health-documents')
      .download(document.file_url.split('/').pop());

    if (downloadError) {
      console.error('Download error:', downloadError);
      return res.status(500).json({
        success: false,
        error: 'Failed to download file for analysis'
      });
    }

    // Convert file to buffer
    const fileBuffer = Buffer.from(await fileData.arrayBuffer());

    let base64Image;
    let mimeType;

    if (document.file_type === 'application/pdf') {
      // Convert PDF to images
      const images = await aiVisionService.convertPDFToImages(fileBuffer);
      base64Image = images[0]; // Use first page
      mimeType = 'image/png';
    } else {
      // Use image directly
      base64Image = fileBuffer.toString('base64');
      mimeType = document.file_type;
    }

    // Analyze with AI vision
    const aiResults = await aiVisionService.analyzeImageWithAI(
      base64Image,
      mimeType,
      document.file_name,
      null, // prompt
      null  // textContent
    );

    // Create health tables from AI results
    const healthTables = createHealthTable(aiResults);

    // Save analysis results to database
    const { data: reportData, error: reportError } = await supabase
      .from('health_reports')
      .insert({
        user_id: userId,
        document_id: documentId,
        test_name: aiResults.testName,
        test_category: aiResults.testCategory,
        test_date: aiResults.testDate,
        results: aiResults.results,
        ai_summary: aiResults.summary,
        normal_ranges: aiResults.normalRanges || {},
        flagged_values: aiResults.flaggedValues || [],
        recommendations: aiResults.recommendations || [],
        ai_analysis: aiResults.aiAnalysis,
        health_tables: healthTables,
        processing_method: 'AI Vision Analysis'
      })
      .select()
      .single();

    if (reportError) {
      console.error('Report save error:', reportError);
      return res.status(500).json({
        success: false,
        error: 'Failed to save analysis results'
      });
    }

    // Update document status
    await supabase
      .from('health_documents')
      .update({ status: 'completed' })
      .eq('id', documentId);

    res.json({
      success: true,
      message: 'Document analyzed successfully',
      data: {
        reportId: reportData.id,
        analysis: aiResults,
        healthTables: healthTables
      }
    });

  } catch (error) {
    console.error('Analysis error:', error);
    res.status(500).json({
      success: false,
      error: error.message || 'Analysis failed'
    });
  }
});

/**
 * @route GET /api/health-documents
 * @desc Get user's health documents
 * @access Private
 */
router.get('/', authenticateUser, async (req, res) => {
  try {
    const userId = req.user.id;
    const { limit = 20, offset = 0 } = req.query;

    // Get health reports instead of documents since we're not storing files anymore
    const { data: reports, error } = await supabase
      .from('health_reports')
      .select(`
        id,
        test_name,
        test_category,
        test_date,
        results,
        ai_summary,
        flagged_values,
        recommendations,
        ai_analysis,
        health_tables,
        processing_method,
        lab_name,
        lab_address,
        lab_contact,
        lab_code,
        patient_name,
        patient_age,
        patient_gender,
        patient_id,
        created_at
      `)
      .eq('user_id', userId)
      .order('created_at', { ascending: false })
      .range(offset, offset + limit - 1);

    if (error) {
      console.error('Database error:', error);
      return res.status(500).json({
        success: false,
        error: 'Failed to fetch health reports'
      });
    }

    res.json({
      success: true,
      data: reports || []
    });

  } catch (error) {
    console.error('Fetch error:', error);
    res.status(500).json({
      success: false,
      error: error.message || 'Failed to fetch documents'
    });
  }
});

/**
 * @route GET /api/health-documents/:id
 * @desc Get specific health document with analysis
 * @access Private
 */
router.get('/:id', authenticateUser, async (req, res) => {
  try {
    const { id } = req.params;
    const userId = req.user.id;

    const { data: document, error } = await supabase
      .from('health_documents')
      .select(`
        *,
        health_reports (
          *
        )
      `)
      .eq('id', id)
      .eq('user_id', userId)
      .single();

    if (error || !document) {
      return res.status(404).json({
        success: false,
        error: 'Document not found'
      });
    }

    res.json({
      success: true,
      data: document
    });

  } catch (error) {
    console.error('Fetch error:', error);
    res.status(500).json({
      success: false,
      error: error.message || 'Failed to fetch document'
    });
  }
});

/**
 * @route DELETE /api/health-documents/:id
 * @desc Delete health document
 * @access Private
 */
router.delete('/:id', authenticateUser, async (req, res) => {
  try {
    const { id } = req.params;
    const userId = req.user.id;

    // Get document first
    const { data: document, error: docError } = await supabase
      .from('health_documents')
      .select('*')
      .eq('id', id)
      .eq('user_id', userId)
      .single();

    if (docError || !document) {
      return res.status(404).json({
        success: false,
        error: 'Document not found'
      });
    }

    // Delete from storage
    const fileName = document.file_url.split('/').pop();
    await supabase.storage
      .from('health-documents')
      .remove([fileName]);

    // Delete from database (cascade will handle related records)
    const { error: deleteError } = await supabase
      .from('health_documents')
      .delete()
      .eq('id', id)
      .eq('user_id', userId);

    if (deleteError) {
      console.error('Delete error:', deleteError);
      return res.status(500).json({
        success: false,
        error: 'Failed to delete document'
      });
    }

    res.json({
      success: true,
      message: 'Document deleted successfully'
    });

  } catch (error) {
    console.error('Delete error:', error);
    res.status(500).json({
      success: false,
      error: error.message || 'Failed to delete document'
    });
  }
});

/**
 * Helper function to create health tables from AI results
 */
function createHealthTables(aiResults) {
  const tables = [];

  // Health parameters table
  if (Object.keys(aiResults.results).length > 0) {
    tables.push({
      name: 'Health Parameters',
      headers: ['Parameter', 'Value', 'Unit', 'Status', 'Normal Range'],
      rows: Object.entries(aiResults.results).map(([param, data]) => [
        param,
        data.value,
        data.unit,
        data.status,
        data.normalRange || 'N/A'
      ])
    });
  }

  // Flagged values table
  if (aiResults.flaggedValues && aiResults.flaggedValues.length > 0) {
    tables.push({
      name: 'Flagged Values',
      headers: ['Parameter', 'Value', 'Status', 'Recommendation'],
      rows: aiResults.flaggedValues.map(flagged => {
        const [param, value, status] = flagged.split(': ');
        return [
          param,
          value,
          status,
          'Consult healthcare provider'
        ];
      })
    });
  }

  return tables;
}

module.exports = router;
