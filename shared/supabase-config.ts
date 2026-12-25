// The publishable key is meant to be public: row level security protects the data.
const LOCAL = {
  url: 'http://127.0.0.1:54321',
  publishableKey: 'sb_publishable_ACJWlzQHlZjBrEguHvfOxg_3BJgxAaH',
}

const PRODUCTION = {
  url: 'https://myegqpbfaaexpnrkdsqs.supabase.co',
  publishableKey: 'sb_publishable_HT9FOpdq1-MEgFN-58CIrA_Wr5MtFWR',
}

export const supabaseConfig = import.meta.env.MODE === 'production' ? PRODUCTION : LOCAL

if (!supabaseConfig.url) throw new Error('Fill in PRODUCTION in shared/supabase-config.ts')
