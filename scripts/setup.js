const { supabase } = require('../config/supabase');
require('dotenv').config();

async function setupDatabase() {
  console.log('🚀 Setting up Health Tracker Backend Database...\n');

  try {
    // Test database connection
    console.log('📊 Testing database connection...');
    const { data, error } = await supabase
      .from('health_documents')
      .select('count')
      .limit(1);

    if (error) {
      console.error('❌ Database connection failed:', error.message);
      console.log('\n📋 Please ensure:');
      console.log('1. Supabase project is created');
      console.log('2. Environment variables are set correctly');
      console.log('3. Database schema is created');
      return;
    }

    console.log('✅ Database connection successful');

    // Check if required tables exist
    console.log('\n🔍 Checking required tables...');
    
    const tables = [
      'health_documents',
      'health_reports',
      'users'
    ];

    for (const table of tables) {
      try {
        const { error: tableError } = await supabase
          .from(table)
          .select('*')
          .limit(1);
        
        if (tableError) {
          console.log(`❌ Table '${table}' not found or not accessible`);
        } else {
          console.log(`✅ Table '${table}' exists`);
        }
      } catch (err) {
        console.log(`❌ Error checking table '${table}':`, err.message);
      }
    }

    // Check storage bucket
    console.log('\n🗄️ Checking storage bucket...');
    try {
      const { data: buckets, error: bucketError } = await supabase.storage.listBuckets();
      
      if (bucketError) {
        console.log('❌ Error accessing storage:', bucketError.message);
      } else {
        const healthBucket = buckets.find(bucket => bucket.name === 'health-documents');
        if (healthBucket) {
          console.log('✅ Storage bucket "health-documents" exists');
        } else {
          console.log('❌ Storage bucket "health-documents" not found');
          console.log('📋 Please create the storage bucket in Supabase dashboard');
        }
      }
    } catch (err) {
      console.log('❌ Error checking storage:', err.message);
    }

    console.log('\n🎉 Database setup check completed!');
    console.log('\n📋 Next steps:');
    console.log('1. Ensure all required tables exist (run the SQL schema)');
    console.log('2. Create storage bucket "health-documents"');
    console.log('3. Set up proper RLS policies');
    console.log('4. Configure environment variables');

  } catch (error) {
    console.error('❌ Setup failed:', error.message);
  }
}

async function checkEnvironment() {
  console.log('🔧 Checking environment variables...\n');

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
    } else {
      console.log(`⚠️  ${varName}: Not set (AI features will be limited)`);
    }
  });

  if (!allRequired) {
    console.log('\n❌ Missing required environment variables!');
    console.log('📋 Please set the following in your .env file:');
    requiredVars.forEach(varName => {
      if (!process.env[varName]) {
        console.log(`   ${varName}=your_value_here`);
      }
    });
    return false;
  }

  console.log('\n✅ All required environment variables are set');
  return true;
}

async function main() {
  console.log('🏥 Health Tracker Backend Setup\n');
  console.log('================================\n');

  const envOk = await checkEnvironment();
  
  if (envOk) {
    await setupDatabase();
  }

  console.log('\n🚀 Setup completed!');
  console.log('📖 Run "npm start" to start the server');
  console.log('📖 Run "npm run dev" for development mode');
}

if (require.main === module) {
  main().catch(console.error);
}

module.exports = { setupDatabase, checkEnvironment };
