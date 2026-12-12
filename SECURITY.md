# Security
Report vulnerabilities privately through GitHub's "Report a vulnerability" (Security tab), not in public issues.
Design rules: bots have no tools, the renderer is sandboxed with no Node access, every IPC argument is validated, the API key is encrypted with the OS keystore, and Claude credentials are never read.
