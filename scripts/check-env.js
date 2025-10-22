require('dotenv').config();

function checkEnvironment() {
  console.log('🔧 Health Tracker Backend Environment Check\n');
  console.log('==========================================\n');

  const requiredVars = [
    'SUPABASE_URL',
    'SUPABASE_SERVICE_ROLE_KEY',
    'SUPABASE_ANON_KEY'
  ];

  const optionalVars = [
    'OPENAI_API_KEY',
    'ANTHROPIC_API_KEY',
    'GOOGLE_API_KEY'
  ];

  let allRequired = true;
  let hasAnyAI = false;

  console.log('📋 Required variables:');
  requiredVars.forEach(varName => {
    const value = process.env[varName];
    if (value) {
      console.log(`✅ ${varName}: ${value.substring(0, 10)}...`);
    } else {
      console.log(`❌ ${varName}: Not set`);
      allRequired = false;
    }
  });

  console.log('\n📋 Optional variables (AI providers):');
  optionalVars.forEach(varName => {
    const value = process.env[varName];
    if (value) {
      console.log(`✅ ${varName}: ${value.substring(0, 10)}...`);
      hasAnyAI = true;
    } else {
      console.log(`⚠️  ${varName}: Not set`);
    }
  });

  console.log('\n📊 Summary:');
  if (allRequired) {
    console.log('✅ All required environment variables are set');
  } else {
    console.log('❌ Missing required environment variables');
  }

  if (hasAnyAI) {
    console.log('✅ At least one AI provider is configured');
  } else {
    console.log('⚠️  No AI providers configured (AI features will be disabled)');
  }

  console.log('\n🌍 Environment:');
  console.log(`   NODE_ENV: ${process.env.NODE_ENV || 'development'}`);
  console.log(`   PORT: ${process.env.PORT || '3001'}`);

  if (allRequired) {
    console.log('\n🎉 Environment is ready!');
    console.log('📖 Run "npm start" to start the server');
  } else {
    console.log('\n❌ Environment is not ready!');
    console.log('📋 Please set the missing required variables in your .env file');
  }

  return allRequired;
}

if (require.main === module) {
  checkEnvironment();
}

module.exports = { checkEnvironment };
