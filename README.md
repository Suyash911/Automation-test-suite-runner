# Automation Suite Runner - Frontend

A React-based web UI for running Playwright, Jest, and Mocha automation spec files without using the command line.

## Features

- **Select Automation Tool**: Choose between Playwright, Jest, or Mocha
- **Specify Repository**: Point to any directory containing spec files
- **Fetch Specs**: Discover all test files matching the pattern (\**/*.spec.ts\ by default)
- **Run Tests**: Select a spec file and run it directly from the browser
- **Live Logs**: Stream test output in real-time with Server-Sent Events (SSE)
- **Error Handling**: Clear error messages from the backend
- **Responsive UI**: Works on desktop and mobile devices

## Prerequisites

- Node.js >= 16
- Backend server running on \http://localhost:3000\

## Installation

\\\ash
cd client
npm install
\\\

## Development

Start the development server (Vite will hot-reload):

\\\ash
npm run dev
\\\

The app will be available at: \http://localhost:5173\

## Building

Build for production:

\\\ash
npm run build
\\\

Preview production build:

\\\ash
npm run preview
\\\

## CORS Configuration

The frontend communicates with the backend via HTTP requests and SSE (Server-Sent Events). The backend already includes CORS middleware configured in \src/app.ts\:

\\\	ypescript
import cors from 'cors';
app.use(cors()); // Allows requests from any origin
\\\

### For Production

If deploying to a different domain, update the backend CORS configuration:

\\\	ypescript
app.use(cors({
  origin: 'https://your-frontend-domain.com',
  credentials: true,
}));
\\\

And update the API URL in [client/src/App.tsx](client/src/App.tsx#L5):

\\\	ypescript
const API_BASE_URL = 'https://your-api-domain.com/api';
\\\

## How to Use

1. **Enter Repository Path**:
   - Input the full path to a directory containing test specs
   - Example: \E:\\AutomationSuitRunner\ or \/home/user/projects/my-tests\

2. **Select Automation Tool**:
   - Choose the testing framework used in your project
   - Supported: Playwright, Jest, Mocha

3. **Fetch Specs**:
   - Click "Fetch Specs" to discover all spec files
   - Optionally customize the glob pattern (default: \**/*.spec.ts\)

4. **Select and Run**:
   - Choose a spec file from the dropdown
   - Click " Run Test" to start the test
   - Watch logs stream in real-time in the console below

5. **View Results**:
   - Exit code is shown in the run info section
   - Exit code 0 = Success, non-zero = Failure
   - Logs are kept for future reference

## File Structure

\\\
client/
 src/
    App.tsx           # Main React component
    App.css           # Styling
    types.ts          # TypeScript type definitions
    main.tsx          # Entry point
    index.css         # Global styles
 package.json
 vite.config.ts        # Vite configuration
 README.md             # This file
\\\

## Backend API Endpoints

The frontend uses these endpoints:

| Method | Endpoint | Purpose |
|--------|----------|---------|
| GET | \/api/specs?repoFolder=&pattern=\ | Fetch spec files |
| POST | \/api/run\ | Start a test run |
| GET | \/api/run/:runId\ | Get run metadata |
| GET | \/api/run/:runId/stream\ | Stream logs (SSE) |

See [server README](../README.md) for backend documentation.

## Troubleshooting

### Backend Connection Error
- Ensure backend is running on \http://localhost:3000\
- Check CORS is enabled (should be by default)
- Verify firewall isn't blocking the connection

### Spec Files Not Found
- Double-check the repository path exists
- Ensure files match the pattern (e.g., \*.spec.ts\)
- Try modifying the pattern to be less restrictive

### Tests Not Running
- Verify the testing framework (Jest, Playwright, Mocha) is installed in the repo
- Check the test file syntax is correct
- Look at backend logs for detailed error messages

## Environment Variables

Create a \.env\ file in the client directory:

\\\env
VITE_API_URL=http://localhost:3000/api
\\\

Update [App.tsx](client/src/App.tsx) to use it:

\\\	ypescript
const API_BASE_URL = import.meta.env.VITE_API_URL || 'http://localhost:3000/api';
\\\

## Performance Notes

- Logs are streamed in real-time via SSE
- Console buffer is limited to 500px height (scrollable)
- Logs are not persisted between page reloads (refresh to clear)
- Large test outputs may impact browser performance

## License

ISC
