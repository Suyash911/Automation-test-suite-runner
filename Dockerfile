FROM node:20.19-alpine

WORKDIR /app

# Install dependencies
COPY package*.json ./
RUN npm install

# Copy client source
COPY . .

# Vite dev server port
EXPOSE 5173

# IMPORTANT: --host allows access outside container
CMD ["npm", "run", "dev", "--", "--host"]