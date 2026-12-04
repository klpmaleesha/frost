import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
export default defineConfig({
  plugins: [react()],
  // Preserve standard backdrop filtering alongside older WebKit's prefixed form.
  build: {cssTarget:['chrome90','safari14']},
  optimizeDeps: {entries:['index.html']},
  server: {watch:{ignored:['**/verification/**','**/paper-android/**','**/test-results*/**','**/lib/**']}},
});
