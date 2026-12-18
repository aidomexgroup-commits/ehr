# ERIKOT PROPERTIES — Third-party notices and references

This application is an independent evolution of the existing Erikot codebase.
The following reference projects were inspected in isolated temporary directories
outside the repository. They are not bundled, installed or deployed as separate
applications.

## OpenStay

- Repository: https://github.com/antsal06/openstay
- License: MIT License (Copyright (c) 2026 openstay contributors)
- What was used: the MIT-licensed iCal (RFC 5545) approach and booking
  overlap concepts inspired the implementation of:
  - `worker/src/platform/routes/bookings.ts` iCal parsing, export and
    external-calendar sync (UID preservation, diff-based updates, conflict
    detection).
  - overlap and availability checks.
- No OpenStay source files were copied verbatim. The implementation was written
  for the Erikot Cloudflare Worker + D1 stack. The MIT notice remains in effect
  for any portion derived from OpenStay:

```
MIT License

Copyright (c) 2026 openstay contributors

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.
```

## LandTen

- Repository: https://github.com/Kasuletrevor/landten
- License status: the repository README states "This project is proprietary
  software. All rights reserved." No LICENSE file was found in the inspected
  copy, and no written permission from the copyright holder was available.
- Decision: **no LandTen code, schema definitions, assets or files were copied,
  adapted or redistributed.** The tenant, lease, rent schedule and maintenance
  features were designed and implemented independently for Erikot from the
  written product requirements and public rental-management concepts.
- If LandTen functionality is to be integrated directly in future, obtain
  written permission from its copyright holder first.

## MarzPay

MarzPay is used only through its public HTTP API. API documentation inspected:
https://wallet.wearemarz.com/documentation (collections, disbursements,
webhooks, API basics).
