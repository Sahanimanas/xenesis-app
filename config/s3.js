// src/s3.js
import { S3Client, PutObjectCommand } from "@aws-sdk/client-s3";
import dotenv from "dotenv";
import { v4 as uuidv4 } from "uuid";

dotenv.config();

// CRITICAL: Utho gives you a bucket-specific endpoint that already includes bucket routing
// We need to use it directly WITHOUT the SDK adding bucket name again
const BUCKET_ENDPOINT = process.env.UTHO_BUCKET_ENDPOINT || "https://mybucketrjhip8nnndkwvztx.innoida.utho.io";

const s3 = new S3Client({
  endpoint: BUCKET_ENDPOINT,
  region: "us-east-1",
  forcePathStyle: true,  // This prevents SDK from prepending bucket name
  credentials: {
    accessKeyId: process.env.UTHO_ACCESS_KEY,
    secretAccessKey: process.env.UTHO_SECRET_KEY
  }
});

export async function uploadBufferToS3(buffer, originalName, mimeType) {
  try {
    // Validate inputs
    if (!buffer || buffer.length === 0) {
      throw new Error("Buffer is empty or undefined");
    }
    
    if (!originalName) {
      throw new Error("Original filename is required");
    }

    // Validate environment variables
    if (!process.env.UTHO_BUCKET) {
      throw new Error("UTHO_BUCKET environment variable is not set");
    }
    
    if (!process.env.UTHO_ACCESS_KEY || !process.env.UTHO_SECRET_KEY) {
      throw new Error("UTHO credentials are not set");
    }

    // Clean filename and create key
    const cleanName = originalName.replace(/[^a-zA-Z0-9.-]/g, "_");
    const key = `uploads/${Date.now()}-${uuidv4()}-${cleanName}`;

    console.log("Uploading to S3:", {
      bucket: process.env.UTHO_BUCKET,
      endpoint: BUCKET_ENDPOINT,
      key: key,
      size: buffer.length,
      mimeType: mimeType
    });

    const cmd = new PutObjectCommand({
      Bucket: process.env.UTHO_BUCKET,
      Key: key,
      Body: buffer,
      ContentType: mimeType || "application/octet-stream"
    });

    const response = await s3.send(cmd);
    
    console.log("✅ Upload successful:", response);

    // Construct public URL - Since we use forcePathStyle: true, 
    // the bucket name is in the path
    const publicUrl = `${BUCKET_ENDPOINT}/${process.env.UTHO_BUCKET}/${key}`;
    
    console.log("📎 Public URL:", publicUrl);
    
    return publicUrl;

  } catch (error) {
    console.error("❌ S3 Upload Error:", {
      message: error.message,
      code: error.Code || error.code,
      statusCode: error.$metadata?.httpStatusCode,
      requestId: error.$metadata?.requestId
    });
    throw error;
  }
}

// Test function to verify S3 configuration
export async function testS3Connection() {
  try {
    const testBuffer = Buffer.from("test upload from nodejs - " + new Date().toISOString());
    const testKey = `test-${Date.now()}.txt`;
    
    console.log("Testing S3 connection...");
    console.log("Endpoint:", BUCKET_ENDPOINT);
    console.log("Bucket:", process.env.UTHO_BUCKET);
    
    const cmd = new PutObjectCommand({
      Bucket: process.env.UTHO_BUCKET,
      Key: testKey,
      Body: testBuffer,
      ContentType: "text/plain"
    });

    await s3.send(cmd);
    
    console.log("✅ S3 connection test successful!");
    console.log(`Test file URL: ${BUCKET_ENDPOINT}/${process.env.UTHO_BUCKET}/${testKey}`);
    return true;
  } catch (error) {
    console.error("❌ S3 connection test failed:", {
      message: error.message,
      code: error.code,
      statusCode: error.$metadata?.httpStatusCode
    });
    return false;
  }
}