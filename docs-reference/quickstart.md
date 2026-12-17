---
title: Quickstart
description: Make your first SubQ API request, a decision with SubQ Snap or text with SubQ Savant.
---

[Create API key](https://console.subq.ai/api-keys)

## Save your API key

```bash
export SUBQ_API_KEY="your_api_key_here"
```

## Make your first request

### SubQ Snap

Ask yes/no, choice, and score questions about text and images. Get typed
answers with probabilities.

```bash title="cURL"
curl --request POST \
  --url https://api.subq.ai/v1/systemone \
  --header "Authorization: Bearer $SUBQ_API_KEY" \
  --header 'Content-Type: application/json' \
  --data '
{
  "model": "subq-snap-1.3",
  "state": "Asthma patient, short of breath since breakfast.",
  "questions": {
    "escalate": {
      "type": "noul",
      "instructions": "Should a nurse see this today?"
    }
  }
}
'
```

```ts title="TypeScript"
const baseURL = "https://api.subq.ai/v1";

const response = await fetch(`${baseURL}/systemone`, {
  method: "POST",
  headers: {
    Authorization: `Bearer ${process.env.SUBQ_API_KEY}`,
    "Content-Type": "application/json",
  },
  body: JSON.stringify({
    model: "subq-snap-1.3",
    state: "Asthma patient, short of breath since breakfast.",
    questions: {
      escalate: {
        type: "noul",
        instructions: "Should a nurse see this today?",
      },
    },
  }),
});
if (!response.ok) throw new Error(await response.text());

const { answers } = await response.json();
console.log(answers.escalate.noul); // probability of yes, 0 to 1
```

```py title="Python"
import os

import httpx2  # pip install httpx2

base_url = "https://api.subq.ai/v1"
api_key = os.environ["SUBQ_API_KEY"]

body = {
    "model": "subq-snap-1.3",
    "state": "Asthma patient, short of breath since breakfast.",
    "questions": {
        "escalate": {
            "type": "noul",
            "instructions": "Should a nurse see this today?",
        },
    },
}

response = httpx2.post(
    f"{base_url}/systemone",
    headers={"Authorization": f"Bearer {api_key}"},
    json=body,
    timeout=60,
)
response.raise_for_status()

answers = response.json()["answers"]
print(answers["escalate"]["noul"])  # probability of yes, 0 to 1
```

[Make a decision](/using-the-api/make-a-decision/)

### SubQ Savant (Preview)

Generate long-context text with the OpenAI SDK.

```bash title="cURL"
curl --request POST \
  --url https://api.subq.ai/v1/responses \
  --header "Authorization: Bearer $SUBQ_API_KEY" \
  --header 'Content-Type: application/json' \
  --data '
{
  "model": "subq-savant-1.4",
  "input": "Explain a force majeure clause in one sentence."
}
'
```

```ts title="TypeScript"
import OpenAI from "openai";

const client = new OpenAI({
  apiKey: process.env.SUBQ_API_KEY,
  baseURL: "https://api.subq.ai/v1",
});

const response = await client.responses.create({
  model: "subq-savant-1.4",
  input: "Explain a force majeure clause in one sentence.",
});

console.log(response.output_text);
```

```py title="Python"
import os

from openai import OpenAI

client = OpenAI(
    api_key=os.environ["SUBQ_API_KEY"],
    base_url="https://api.subq.ai/v1",
)

response = client.responses.create(
    model="subq-savant-1.4",
    input="Explain a force majeure clause in one sentence.",
)

print(response.output_text)
```

[Generate text](/using-the-api/generate-text/)

[FAQ](/using-the-api/faq/): Answers on API keys, models, billing, and data retention.

[SubQ Playground](https://playground.subq.ai): Try interactive Snap decisions in the browser.

[SubQ Search](https://search.subq.ai): Search large file sets with long-context Savant.
