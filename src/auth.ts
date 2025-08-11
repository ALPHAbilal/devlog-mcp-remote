interface AuthResult {
  valid: boolean;
  userId?: string;
  projectId?: string;
  tier?: 'free' | 'pro' | 'team' | 'enterprise';
  error?: string;
}

interface APIKey {
  key: string;
  userId: string;
  projectId: string;
  scopes: string[];
  tier: string;
  rateLimit: {
    requests: number;
    window: string;
  };
}

export async function authenticateRequest(request: Request, env: any): Promise<AuthResult> {
  const authHeader = request.headers.get('Authorization');
  
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return {
      valid: false,
      error: 'Missing or invalid Authorization header',
    };
  }

  const apiKey = authHeader.substring(7); // Remove 'Bearer ' prefix
  
  // Validate API key format (dvlg_sk_live_xxxxx)
  if (!apiKey.startsWith('dvlg_sk_')) {
    return {
      valid: false,
      error: 'Invalid API key format',
    };
  }

  try {
    // In production, this would validate against Supabase
    // For now, we'll do a simple validation
    const keyParts = apiKey.split('_');
    const environment = keyParts[2]; // 'live' or 'test'
    
    if (environment === 'test') {
      // Test key for development
      return {
        valid: true,
        userId: 'test-user-id',
        projectId: 'test-project-id',
        tier: 'free',
      };
    }

    // Production key validation would happen here
    // This would typically involve:
    // 1. Checking the key against a database
    // 2. Verifying it hasn't been revoked
    // 3. Checking rate limits
    // 4. Getting associated user/project info

    // For demo purposes, accept any properly formatted key
    return {
      valid: true,
      userId: 'user-' + generateHash(apiKey),
      projectId: 'project-' + generateHash(apiKey + '-project'),
      tier: 'pro',
    };
  } catch (error) {
    return {
      valid: false,
      error: 'Authentication failed',
    };
  }
}

function generateHash(input: string): string {
  // Simple hash for demo - in production use proper hashing
  let hash = 0;
  for (let i = 0; i < input.length; i++) {
    const char = input.charCodeAt(i);
    hash = ((hash << 5) - hash) + char;
    hash = hash & hash; // Convert to 32-bit integer
  }
  return Math.abs(hash).toString(36);
}

export async function checkRateLimit(
  env: any,
  userId: string,
  tier: string
): Promise<{ allowed: boolean; remaining: number }> {
  const limits = {
    free: { requests: 10, window: 60 }, // 10 requests per minute
    pro: { requests: 100, window: 60 }, // 100 requests per minute
    team: { requests: 500, window: 60 }, // 500 requests per minute
    enterprise: { requests: 1000, window: 60 }, // 1000 requests per minute
  };

  const limit = limits[tier as keyof typeof limits] || limits.free;
  const key = `ratelimit:${userId}:${Math.floor(Date.now() / 1000 / limit.window)}`;

  try {
    const current = await env.CACHE.get(key);
    const count = current ? parseInt(current) : 0;

    if (count >= limit.requests) {
      return { allowed: false, remaining: 0 };
    }

    await env.CACHE.put(key, String(count + 1), {
      expirationTtl: limit.window,
    });

    return { allowed: true, remaining: limit.requests - count - 1 };
  } catch (error) {
    // On error, allow the request but log it
    console.error('Rate limit check failed:', error);
    return { allowed: true, remaining: -1 };
  }
}