const axios = require('axios');

const BASE_URL = process.env.API_BASE_URL || 'http://localhost:3001';

async function testAPI() {
  console.log('🧪 Health Tracker Backend API Test\n');
  console.log('==================================\n');

  const tests = [
    {
      name: 'Health Check',
      method: 'GET',
      url: '/health',
      expectedStatus: 200
    },
    {
      name: 'API Status',
      method: 'GET',
      url: '/api/status',
      expectedStatus: 200
    },
    {
      name: 'Test Endpoint',
      method: 'GET',
      url: '/api/test',
      expectedStatus: 200
    },
    {
      name: 'AI Status',
      method: 'GET',
      url: '/api/ai/status',
      expectedStatus: 200
    }
  ];

  let passed = 0;
  let failed = 0;

  for (const test of tests) {
    try {
      console.log(`🔍 Testing ${test.name}...`);
      
      const response = await axios({
        method: test.method,
        url: `${BASE_URL}${test.url}`,
        timeout: 5000
      });

      if (response.status === test.expectedStatus) {
        console.log(`✅ ${test.name}: PASSED (${response.status})`);
        passed++;
      } else {
        console.log(`❌ ${test.name}: FAILED (expected ${test.expectedStatus}, got ${response.status})`);
        failed++;
      }

    } catch (error) {
      console.log(`❌ ${test.name}: FAILED (${error.message})`);
      failed++;
    }
  }

  console.log('\n📊 Test Results:');
  console.log(`✅ Passed: ${passed}`);
  console.log(`❌ Failed: ${failed}`);
  console.log(`📈 Success Rate: ${Math.round((passed / (passed + failed)) * 100)}%`);

  if (failed === 0) {
    console.log('\n🎉 All tests passed! Backend is working correctly.');
  } else {
    console.log('\n⚠️  Some tests failed. Please check the server logs.');
  }
}

async function testStreaming() {
  console.log('\n🌊 Testing Streaming Endpoints...\n');

  try {
    console.log('🔍 Testing AI streaming...');
    
    const response = await axios.post(`${BASE_URL}/api/ai/test-stream`, {
      messages: [
        { role: 'user', content: 'Hello! Can you tell me about health monitoring?' }
      ]
    }, {
      responseType: 'stream',
      timeout: 10000
    });

    let data = '';
    response.data.on('data', (chunk) => {
      data += chunk.toString();
    });

    response.data.on('end', () => {
      console.log('✅ Streaming test completed');
      console.log('📊 Received data length:', data.length);
    });

  } catch (error) {
    console.log('❌ Streaming test failed:', error.message);
  }
}

async function main() {
  await testAPI();
  await testStreaming();
}

if (require.main === module) {
  main().catch(console.error);
}

module.exports = { testAPI, testStreaming };
