const llm = require('./llm');
const { sanitizeLog, parseJson } = require('./ai-utils');

const SIGNATURE = `Best,

Brian L. Plescher
Founder & Principal Consultant
Sonexial | (616) 502-5320 | www.sonexial.com`;

function generateTemplatePitch(scanReport, recipientName = 'there', options = {}) {
    const mode = options.mode || scanReport?.mode || 'smb';
    const previewUrl = options.previewUrl || 'https://sonexial.com/scan/';
    const url = scanReport?.url || 'your website';
    let host = url;
    try { host = new URL(url).hostname.replace(/^www\./, ''); } catch {}

    const score = scanReport?.score ?? 0;
    const grade = scanReport?.geo_grade || 'Needs Review';
    const failures = scanReport?.critical_failures || [];
    const recs = scanReport?.recommendations || [];
    const topFindings = [...failures, ...recs].slice(0, 3);

    if (mode === 'smb') {
        const recommendedPackage = score < 60
            ? '72-Hour Done-For-You GEO Fix Sprint ($750) or 30-Page GEO Diagnostic ($297)'
            : '30-Page GEO Diagnostic ($297) or 72-Hour Done-For-You GEO Fix Sprint ($750)';

        const subject = `AI search readiness check on ${host} (${score}/100)`;
        const findingsBlock = topFindings.length > 0
            ? `Your site currently scores ${score}/100 (${grade}). ${topFindings.length === 1 ? 'One specific technical gap stood out' : `${topFindings.length} specific technical gaps stood out`}:\n\n${topFindings.map(f => `• ${f}`).join('\n\n')}`
            : `Your homepage currently scores ${score}/100 (${grade}) with zero critical homepage gaps detected. Our 30-page deep crawl checks your inner service, location, and FAQ pages to verify that every key page matches this standard.`;

        const emailDraft = `Hi ${recipientName},

I recently ran our technical Generative Engine Optimization (GEO) scanner on ${host} to check the public signals that AI search systems (ChatGPT Search, Perplexity, Claude, and Google AI Overviews) use when prospective clients ask who to recommend.

${findingsBlock}

You have two zero-hassle ways to go deeper without changing your website's visual design:

• Option 1 ($297 — DIY Diagnostic): Get our full 30-page GEO Diagnostic, which audits your inner pages and delivers ready-to-paste JSON-LD schema plus a prioritized 30-day fix plan: https://sonexial.com/kits

• Option 2 ($750 — Done-For-You in 72 Hours): My studio in Grand Haven will engineer and install the complete AI-readiness schema & semantic fix pack directly on ${host} this week, including a before/after verification scan.

If you'd like to see a 1-page scope of what's included, just reply "yes" to this email.

${SIGNATURE}`;

        return {
            subject,
            email_draft: emailDraft,
            recommended_package: recommendedPackage,
            key_findings_summary: topFindings,
            generated_by: 'template'
        };
    }

    const recommendedPackage = score < 45
        ? 'Author Starter ($497) or GEO Diagnostic ($297)'
        : 'GEO Diagnostic ($297)';

    const authorFindingsBlock = topFindings.length > 0
        ? `Your site scored ${score}/100 (${grade}). Key gaps detected:\n${topFindings.map(f => `• ${f}`).join('\n')}`
        : `Your homepage scored ${score}/100 (${grade}) with zero critical homepage gaps detected.`;

    const subject = `Quick note on ${host}'s AI discoverability signals (${score}/100)`;
    const emailDraft = `Hi ${recipientName},

As a fellow author and founder of Sonexial, I ran a quick technical readiness scan on ${host} to see what public entity and book signals AI search crawlers can currently read.

${authorFindingsBlock}

If you manage your own site, our 30-page GEO Diagnostic ($297) audits your inner pages and generates ready-to-paste Person & Book JSON-LD schema, robots.txt rules, and llms.txt. Or if you'd rather have us handle the implementation ($497 Author Starter), just reply "yes" and I'll send the details over.

${SIGNATURE}`;

    return {
        subject,
        email_draft: emailDraft,
        recommended_package: recommendedPackage,
        key_findings_summary: topFindings,
        generated_by: 'template'
    };
}

async function generatePitch(scanReport, recipientName = 'there', options = {}) {
    const mode = options.mode || scanReport?.mode || 'smb';
    const useLlm = options.useLlm !== false;
    const fallback = generateTemplatePitch(scanReport, recipientName, { ...options, mode });

    if (!useLlm) {
        return fallback;
    }

    console.log(`Starting ${mode} pitch generation for ${sanitizeLog(recipientName)} (${sanitizeLog(scanReport?.url || 'unknown url')})...`);

    const url = scanReport?.url || 'their website';
    const score = scanReport?.score ?? 0;
    const grade = scanReport?.geo_grade || 'Needs Review';
    const criticalFailures = scanReport?.critical_failures || [];
    const recommendations = scanReport?.recommendations || [];

    const roleContext = mode === 'smb'
        ? `You are Brian L. Plescher, Founder & Principal Consultant of Sonexial (Grand Haven, MI). You help businesses and professional practices structure their websites for AI-era discovery (Generative Engine Optimization / GEO).`
        : `You are Brian L. Plescher, Founder & Principal Consultant of Sonexial and fellow author.`;

    const packageOptions = mode === 'smb'
        ? `Option 1 ($297 — DIY 30-Page GEO Diagnostic) or Option 2 ($750 — Done-For-You in 72 Hours)`
        : `GEO Diagnostic ($297), Author Starter ($497), or Author Platform ($3,000)`;

    const prompt = `
${roleContext}
We ran a technical Generative Engine Optimization (GEO) readiness audit on ${recipientName}'s website: ${url}.

Verified Audit Findings (STRICT GROUND TRUTH — DO NOT CONTRADICT OR INVENT GAPS):
- Technical readiness score: ${score}/100 (${grade})
- Score Breakdown: ${JSON.stringify(scanReport?.score_breakdown || {})}
- Critical Failures: ${JSON.stringify(criticalFailures)}
- Key Recommendations: ${JSON.stringify(recommendations)}

Write a clear, business-friendly summary note to ${recipientName} (<190 words):
- STRICT GROUNDING RULE: ONLY mention gaps explicitly listed in Critical Failures or Key Recommendations above. NEVER invent missing H1 tags, missing JSON-LD, or missing FAQPage schema if they are not in the lists above.
- If there are 0 failures and 0 recommendations, congratulate them on strong homepage foundations and explain that a 30-page diagnostic verifies inner service/location/FAQ pages.
- Recommend ${packageOptions}.
- End with this exact signature:
${SIGNATURE}

Output valid JSON ONLY — no markdown fences:
{
  "subject": "AI search readiness check on ${url} (${score}/100)",
  "email_draft": "Full text of the personalized summary note.",
  "recommended_package": "Recommended package name and price",
  "key_findings_summary": ["Only actual findings from Critical Failures / Key Recommendations, or an empty array if none"]
}
`;

    try {
        const raw = await llm.complete(prompt, { maxTokens: 1000 });
        const deliverables = parseJson(raw, 'scan pitch deliverables');
        return {
            subject: deliverables.subject || fallback.subject,
            email_draft: deliverables.email_draft || fallback.email_draft,
            recommended_package: deliverables.recommended_package || fallback.recommended_package,
            key_findings_summary: deliverables.key_findings_summary || fallback.key_findings_summary,
            generated_by: 'llm'
        };
    } catch (err) {
        console.warn('LLM pitch unavailable, using deterministic template:', sanitizeLog(err.message));
        return fallback;
    }
}

module.exports = { generatePitch, generateTemplatePitch, SIGNATURE };
