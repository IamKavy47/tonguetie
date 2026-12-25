/** In production vercel.json routes /api/* to FastAPI. This rewrite is only for
 *  `npm run dev` next to a local uvicorn on :8000. */
const nextConfig = {
  async rewrites() {
    return process.env.NODE_ENV === "development"
      ? [{ source: "/api/:path*", destination: "http://127.0.0.1:8000/api/:path*" }]
      : [];
  },
};
export default nextConfig;
