# Health Tracker Backend

A comprehensive backend API for the Health Tracker AI application, featuring PDF processing, AI vision analysis, and streaming responses.

## 🚀 Features

- **AI Vision Processing**: Analyze health documents with OpenAI, Anthropic, and Google AI
- **PDF Processing**: Convert PDFs to images for AI analysis
- **Streaming Responses**: Real-time AI chat completions via Server-Sent Events
- **File Upload**: Secure file upload with Supabase Storage
- **Database Integration**: Full Supabase integration with RLS policies
- **CORS Support**: Proper CORS configuration for frontend integration
- **Health Monitoring**: Track and analyze health documents over time

## 📋 Prerequisites

- Node.js 18+ 
- Supabase account and project
- AI API keys (OpenAI, Anthropic, or Google)

## 🛠️ Installation

1. **Clone and navigate to the backend directory:**
   ```bash
   cd healthTracker-backend
   ```

2. **Install dependencies:**
   ```bash
   npm install
   ```

3. **Set up environment variables:**
   ```bash
   cp .env.example .env
   ```
   
   Fill in your environment variables:
   ```env
   # Supabase Configuration
   SUPABASE_URL=your_supabase_url
   SUPABASE_SERVICE_ROLE_KEY=your_service_role_key
   SUPABASE_ANON_KEY=your_anon_key
   
   # AI Providers (at least one required)
   OPENAI_API_KEY=your_openai_key
   ANTHROPIC_API_KEY=your_anthropic_key
   GOOGLE_API_KEY=your_google_key
   
   # Server Configuration
   PORT=3001
   NODE_ENV=development
   ```

4. **Set up the database:**
   - Go to your Supabase dashboard
   - Navigate to SQL Editor
   - Run the contents of `database/schema.sql`

5. **Verify setup:**
   ```bash
   npm run check-env
   npm run setup
   ```

## 🚀 Running the Server

### Development Mode
```bash
npm run dev
```

### Production Mode
```bash
npm start
```

### Test the API
```bash
npm test
```

## 📚 API Endpoints

### Health & Status
- `GET /health` - Health check
- `GET /api/status` - API status
- `GET /api/test` - Test endpoint

### Health Documents
- `POST /api/health-documents/upload` - Upload health document
- `POST /api/health-documents/analyze` - Analyze document with AI
- `GET /api/health-documents` - Get user's documents
- `GET /api/health-documents/:id` - Get specific document
- `DELETE /api/health-documents/:id` - Delete document

### AI Services
- `GET /api/ai/status` - AI provider status
- `POST /api/ai/chat-completion-stream` - Streaming chat completion
- `POST /api/ai/health-chat-stream` - Health-specific streaming chat
- `POST /api/ai/test-stream` - Test streaming (public)
- `POST /api/ai/simple-chat` - Simple non-streaming chat

## 🔧 Configuration

### CORS
The backend is configured with CORS support for:
- `http://localhost:3000` (Next.js dev)
- `http://localhost:3001` (Backend dev)
- `http://localhost:3002` (Additional dev port)
- Production domains (configurable)

### File Upload
- Maximum file size: 10MB
- Supported formats: PDF, JPG, PNG
- Files stored in Supabase Storage

### AI Providers
The backend supports multiple AI providers:
- **OpenAI**: GPT-4o for vision and chat
- **Anthropic**: Claude 3.5 Sonnet for vision and chat
- **Google**: Gemini 1.5 Pro for vision and chat

## 📊 Database Schema

### Tables
- `users` - User profiles (extends Supabase auth)
- `health_documents` - Uploaded health documents
- `health_reports` - AI analysis results
- `test_comparisons` - Health trend comparisons

### Storage
- `health-documents` bucket for file storage

## 🔒 Security

- Row Level Security (RLS) enabled on all tables
- User-specific data access policies
- Secure file upload with validation
- JWT token authentication

## 🌊 Streaming

The backend supports Server-Sent Events (SSE) for real-time AI responses:

```javascript
const eventSource = new EventSource('/api/ai/chat-completion-stream', {
  method: 'POST',
  headers: {
    'Content-Type': 'application/json',
    'Authorization': 'Bearer your-jwt-token'
  },
  body: JSON.stringify({
    messages: [{ role: 'user', content: 'Hello!' }]
  })
});

eventSource.onmessage = (event) => {
  const data = JSON.parse(event.data);
  console.log(data);
};
```

## 🧪 Testing

Run the test suite:
```bash
npm test
```

Test specific endpoints:
```bash
# Health check
curl http://localhost:3001/health

# API status
curl http://localhost:3001/api/status

# AI status
curl http://localhost:3001/api/ai/status
```

## 📝 Environment Variables

| Variable | Required | Description |
|----------|----------|-------------|
| `SUPABASE_URL` | Yes | Supabase project URL |
| `SUPABASE_SERVICE_ROLE_KEY` | Yes | Supabase service role key |
| `SUPABASE_ANON_KEY` | Yes | Supabase anonymous key |
| `OPENAI_API_KEY` | No* | OpenAI API key |
| `ANTHROPIC_API_KEY` | No* | Anthropic API key |
| `GOOGLE_API_KEY` | No* | Google AI API key |
| `PORT` | No | Server port (default: 3001) |
| `NODE_ENV` | No | Environment (development/production) |

*At least one AI provider key is required for AI features.

## 🚀 Deployment

### Render.com
1. Connect your GitHub repository
2. Set environment variables
3. Deploy

### Vercel
1. Install Vercel CLI
2. Run `vercel`
3. Set environment variables

### Docker
```dockerfile
FROM node:18-alpine
WORKDIR /app
COPY package*.json ./
RUN npm ci --only=production
COPY . .
EXPOSE 3001
CMD ["npm", "start"]
```

## 📖 Usage Examples

### Upload and Analyze Document
```javascript
const formData = new FormData();
formData.append('file', file);
formData.append('documentType', 'lab_report');

const response = await fetch('/api/health-documents/upload', {
  method: 'POST',
  headers: {
    'Authorization': 'Bearer your-jwt-token'
  },
  body: formData
});

const { data } = await response.json();
const documentId = data.documentId;

// Analyze the document
const analysisResponse = await fetch('/api/health-documents/analyze', {
  method: 'POST',
  headers: {
    'Content-Type': 'application/json',
    'Authorization': 'Bearer your-jwt-token'
  },
  body: JSON.stringify({ documentId })
});
```

### Streaming Chat
```javascript
const eventSource = new EventSource('/api/ai/health-chat-stream', {
  method: 'POST',
  headers: {
    'Content-Type': 'application/json',
    'Authorization': 'Bearer your-jwt-token'
  },
  body: JSON.stringify({
    messages: [
      { role: 'user', content: 'Explain my blood test results' }
    ]
  })
});

eventSource.onmessage = (event) => {
  const data = JSON.parse(event.data);
  if (data.type === 'content') {
    console.log(data.content);
  }
};
```

## 🤝 Contributing

1. Fork the repository
2. Create a feature branch
3. Make your changes
4. Add tests
5. Submit a pull request

## 📄 License

ISC License - see LICENSE file for details.

## 🆘 Support

For support and questions:
- Check the API documentation
- Review the test files
- Open an issue on GitHub

---

**Health Tracker Backend** - Powered by AI Vision and Streaming Technology 🏥🤖
