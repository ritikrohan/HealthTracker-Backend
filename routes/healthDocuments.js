const express = require('express');
const multer = require('multer');
const router = express.Router();
const { authenticateUser } = require('../middleware/auth');
const { supabase } = require('../config/supabase');
const aiVisionService = require('../services/aiVisionService');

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
      document.file_name
    );

    // Create health tables from AI results
    const healthTables = createHealthTables(aiResults);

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

    const { data: documents, error } = await supabase
      .from('health_documents')
      .select(`
        *,
        health_reports (
          id,
          test_name,
          test_category,
          test_date,
          ai_summary,
          created_at
        )
      `)
      .eq('user_id', userId)
      .order('created_at', { ascending: false })
      .range(offset, offset + limit - 1);

    if (error) {
      console.error('Database error:', error);
      return res.status(500).json({
        success: false,
        error: 'Failed to fetch documents'
      });
    }

    res.json({
      success: true,
      data: documents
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
