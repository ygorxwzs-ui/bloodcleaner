# Security Policy

## Supported Versions

BloodCleaner is under active development.
Security fixes are applied to the latest version on `main`.

| Version | Supported |
|---------|-----------|
| Latest `main` | Yes |
| Older builds | No |

## Reporting a Vulnerability

Please report security vulnerabilities privately through
[GitHub Security Advisories](https://github.com/ygorxwzs-ui/bloodcleaner/security/advisories/new).

Do not disclose vulnerabilities through public issues
or pull requests before a fix is available.

Include the following information when possible:

- BloodCleaner version or commit hash
- Operating system and affected integration
- Steps to reproduce using disposable files
- Expected and actual behavior
- Potential impact

Remove personal paths, credentials and sensitive
information before sharing any reports.

## Security Scope

We particularly welcome reports involving:

- Unintended file deletion or movement
- Git tracking and whitelist protection failures
- Path traversal and symbolic link handling
- Unauthorized MCP tool execution
- Exposure of sensitive filesystem information
- Agent integration and notification vulnerabilities

## Safe Usage

- Preview matches with `scan` before cleanup.
- Require explicit approval for the MCP `run` tool.
- Keep backups of important files.
- Review exclusions before enabling scheduled cleanup.

BloodCleaner permanently deletes purged files.
Deleted items bypass the Recycle Bin.

## Responsible Disclosure

Please allow reasonable time for investigation and
remediation before publicly disclosing a vulnerability.

Thank you for helping keep BloodCleaner safe.
