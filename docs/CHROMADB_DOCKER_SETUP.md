# ChromaDB Docker Image for Railway

## Docker Image URL/Registry:

**Official ChromaDB Docker Image:**
```
chromadb/chroma:latest
```

Or use a specific version:
```
chromadb/chroma:0.4.22
```

## For Railway Deployment:

When Railway asks for "Image URL" or "Docker Image", use:

```
chromadb/chroma:latest
```

## Full Railway Setup:

1. **New Project** → **Deploy from Docker Hub**
2. **Image:** `chromadb/chroma:latest`
3. **Port:** `8000`
4. **Environment Variables:** (none needed for basic setup)
5. Deploy!

## Alternative: Use Dockerfile

If Railway needs a Dockerfile, create one:

```dockerfile
FROM chromadb/chroma:latest
EXPOSE 8000
CMD ["chroma", "run", "--host", "0.0.0.0", "--port", "8000"]
```

## After Deployment:

Railway will give you a URL like:
- `chromadb-production.up.railway.app`

Then set in your Flask backend:
```
CHROMA_HOST=chromadb-production.up.railway.app
CHROMA_PORT=8000
```

## Docker Hub Link:

https://hub.docker.com/r/chromadb/chroma

---

**That's it!** Just use `chromadb/chroma:latest` as the image name.

