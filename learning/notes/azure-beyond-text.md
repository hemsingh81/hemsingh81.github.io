---
title: Chapter 5 · Beyond text — vision, speech and custom models
track: Azure AI Playbook
date: 2026-12-01
summary: How to give your AI eyes, ears and specialist skills on Azure, with multimodal models, Azure AI Vision, Azure AI Speech, Document Intelligence, Content Understanding, Azure Machine Learning and fine-tuning, and how to choose between them.
---

## In short

Real customers don't only type. They send **photos** of broken products, **call** the helpline, and attach **scanned invoices**. In this chapter, the AirPure Support Copilot learns to see, hear and read documents. You'll also learn when a general model isn't enough and you need a **custom model** from Azure Machine Learning or fine-tuning. Most importantly, you'll learn which Azure service fits which job, because picking the wrong one is the most common (and most expensive) mistake here.

> **Related tracks:** [RAG and LLM Applications: Ch 4 · Data ingestion and layout-aware parsing](#rag-ingestion); [RAG and LLM Applications: Ch 11 · Multimodal RAG, latency engineering and production resilience](#rag-multimodal-latency).

## The hook: the ticket with no words

Monday morning. A new ticket lands in the AirPure queue. It contains:

- **No text at all.** Just a blurry phone photo of an AirPure 300 with a cracked front grille.
- Ten minutes later, the same customer **calls** the helpline: four minutes of frustrated audio.
- An hour after that, they email a **scanned PDF** of their invoice, slightly crooked, with a coffee stain.

Our text-only copilot from earlier chapters looks at this ticket and sees… nothing. Zero words to read.

> **Aha!** For many businesses, the most valuable information **isn't text**. It's in photos, calls, forms and scans. An AI that only reads typed text is working with one eye closed.

By the end of this chapter, the copilot will:
1. look at the photo and say "cracked front grille, likely shipping damage",
2. turn the call into a transcript and a three-line summary,
3. pull the order number, date and total out of the scanned invoice,
4. combine all three into the same support form from [Chapter 1](#azure-how-ai-thinks).

## Part 1: The big choice, a generalist or a specialist?

Before any code, here's the decision you'll make again and again in this chapter.

Think of a **hospital**. A brilliant **general practitioner** can look at almost anything and give a sensible opinion. But for an MRI scan, you want the **radiologist**: a specialist who does one thing, extremely accurately, quickly and cheaply at volume.

| | The generalist: a multimodal LLM | The specialists: Foundry Tools |
|---|---|---|
| Examples | A current multimodal GPT deployment (GPT-5.x or GPT-6.x class) reading images, or a `gpt-audio` model for speech | Azure AI Vision, Speech, Document Intelligence, Translator, Language |
| Strength | Understands context, follows instructions, reasons across inputs | Precise, predictable, structured output, built for scale |
| Weakness | Can invent details; costlier per item; less predictable | Does only its one job; needs gluing together |
| Output | Whatever you ask for (ideally strict JSON) | A fixed, documented structure (words with positions, fields with confidence scores) |
| Best for | "What's going on in this photo, and is it covered by warranty?" | "Extract every word from 50,000 invoices a month with confidence scores" |

> **Aha!** The winning pattern is usually **both**: the specialist **extracts** reliably, and the generalist **reasons** over what was extracted. A radiologist reads the scan; the GP talks to the patient.

A quick naming note: Microsoft now groups its prebuilt AI services (Vision, Speech, Language, Translator, Document Intelligence, Content Safety and more) under the name **Foundry Tools**, formerly *Azure AI Services*. The individual service names and SDKs are largely unchanged. Check Microsoft Learn, because names change often.

## Part 2: Eyes, part one, multimodal models

### Let the model look at the photo

Modern chat models deployed in Microsoft Foundry can accept **images** as input alongside text. You send the photo the same way you send a message, and ask for **structured output** so your code gets fields, not a poem.

```python
# vision_triage.py  (shape only: check names against the SDK version you install)
import base64, json
from openai import OpenAI
from azure.identity import DefaultAzureCredential, get_bearer_token_provider

token_provider = get_bearer_token_provider(DefaultAzureCredential(), "https://ai.azure.com/.default")
client = OpenAI(
    base_url="https://<your-resource>.openai.azure.com/openai/v1/",
    api_key=token_provider,     # Entra ID token instead of a key
)

with open("ticket_photo.jpg", "rb") as f:
    image_b64 = base64.b64encode(f.read()).decode()

schema = {
    "type": "object",
    "properties": {
        "product_visible": {"type": "boolean"},
        "damage_type": {"type": "string", "enum": ["none", "cracked_casing", "broken_grille",
                                                    "missing_part", "water_damage", "unclear"]},
        "likely_cause": {"type": "string", "enum": ["shipping", "use", "manufacturing", "unknown"]},
        "evidence": {"type": "string", "description": "What in the image supports this, in one sentence"},
        "image_quality": {"type": "string", "enum": ["good", "poor"]},
    },
    "required": ["product_visible", "damage_type", "likely_cause", "evidence", "image_quality"],
    "additionalProperties": False,
}

response = client.chat.completions.create(
    model="<your-multimodal-deployment>",
    messages=[
        {"role": "system", "content": "You inspect photos of AirPure air purifiers for support triage. "
                                      "Describe only what is visible. If unsure, use 'unclear' or 'unknown'."},
        {"role": "user", "content": [
            {"type": "text", "text": "Classify the damage in this customer photo."},
            {"type": "image_url", "image_url": {"url": f"data:image/jpeg;base64,{image_b64}"}},
        ]},
    ],
    response_format={"type": "json_schema", "json_schema": {"name": "damage", "schema": schema, "strict": True}},
)
damage = json.loads(response.choices[0].message.content)
# {"product_visible": true, "damage_type": "broken_grille", "likely_cause": "shipping", ...}
```

Notice the design choices:
- **Enums, not free text.** "broken_grille" can drive a business rule; "the grille appears to have sustained some damage" can't.
- **An escape hatch.** "unclear" and "unknown" let the model admit it can't tell, instead of guessing.
- **An evidence field.** It forces the model to point at what it saw, which makes reviews faster.
- **Image quality.** A poor photo routes to "please send a clearer photo" rather than a confident wrong answer.

> **Watch out!** Multimodal models can **hallucinate visual details**, confidently describing a crack that's actually a reflection. For anything that moves money (approving a replacement), the image classification is **input to a human decision**, never the decision itself.

Here's where the model's answer goes, and where it stops:

```mermaid
flowchart LR
  ph["Customer photo"] --> mm["Multimodal model<br/>enums, evidence, image quality"]
  mm --> q{"Image quality?"}
  q -->|"poor"| ask["Please send a clearer photo"]
  q -->|"good"| out["Damage type, likely cause<br/>and the evidence sentence"]
  out --> hum["A person decides<br/>on the replacement"]
```

> **Try this yourself:** Run the code on three photos: a clearly damaged product, an undamaged one, and a photo of your coffee mug. Does the mug come back as `product_visible: false`? If not, improve the system prompt and run all three again.

### Images and tokens: the hidden cost

Images are converted into tokens too, and a high-resolution photo can cost as much as a page of text or more. To keep costs sane:
- **Resize** large photos before sending (most damage is visible at modest resolution).
- Use the **low-detail** setting where the model supports it, for simple classification.
- **Don't send the same image twice.** Cache the classification result against a hash of the image.

## Part 3: Eyes, part two, Azure AI Vision

**Azure AI Vision** is the specialist for images. Its Image Analysis capability returns things like:

| Feature | What you get | AirPure use |
|---|---|---|
| **Caption** | A one-line description of the image | Quick preview in the support queue |
| **Tags and objects** | Labels and bounding boxes | "Is there an air purifier in the photo at all?" |
| **Read (OCR)** | Every printed or handwritten word, with positions | Reading the **serial number sticker** on the back of the unit |
| **People detection** | Where people appear | Finding faces to **blur** before storing (see pitfalls) |

```python
# read_serial.py  (shape only)
from azure.ai.vision.imageanalysis import ImageAnalysisClient
from azure.ai.vision.imageanalysis.models import VisualFeatures
from azure.identity import DefaultAzureCredential

client = ImageAnalysisClient(
    endpoint="https://<your-vision-resource>.cognitiveservices.azure.com/",
    credential=DefaultAzureCredential(),
)

with open("serial_sticker.jpg", "rb") as f:
    result = client.analyze(image_data=f.read(), visual_features=[VisualFeatures.READ, VisualFeatures.CAPTION])

print(result.caption.text)                 # "a white label with black text"
for block in result.read.blocks:
    for line in block.lines:
        print(line.text)                   # "SN: AP300-2026-0047719"
```

### Vision service or multimodal LLM?

| Job | Pick | Why |
|---|---|---|
| Read a serial number exactly | **AI Vision Read (OCR)** | Precise characters, positions, no "creative" reading |
| "Is the product damaged, and how?" | **Multimodal LLM** | Needs judgement and context |
| Check 100,000 product photos for "is there a product?" | **AI Vision** (or a custom vision model) | Cheap and fast at volume |
| "Does this photo match the customer's complaint?" | **Multimodal LLM** | Reasoning across text and image |

> **Aha!** For **exact characters** (serial numbers, codes, amounts), use OCR, then *validate* with code: a regex for the serial format, then an exact lookup in your product registry. An LLM might "helpfully" correct `AP300-0047719` to something that *looks* more right.

The exact-characters path, step by step:

```mermaid
flowchart LR
  st["Photo of the<br/>serial sticker"] --> ocr["Azure AI Vision<br/>Read OCR"]
  ocr --> rx{"Matches the<br/>serial format?"}
  rx -->|"yes"| look{"Exact match in the<br/>product registry?"}
  look -->|"yes"| ok["Serial confirmed"]
  rx -->|"no"| bad["Rejected by code"]
  look -->|"no"| bad
```

## Part 4: Ears, Azure AI Speech

### What Speech can do

**Azure AI Speech** handles the full voice loop:

| Capability | What it does | AirPure use |
|---|---|---|
| **Speech to text** (real-time) | Live transcription as someone speaks | A voice assistant on the helpline |
| **Batch transcription** | Transcribe recorded files at scale, with speaker separation (diarisation) | Every support call, transcribed overnight |
| **Fast transcription** | Quick, synchronous transcription of short files | A voice note attached to a ticket |
| **Text to speech** | Natural neural voices, with SSML for pace and emphasis | Reading the reply aloud on the phone line |
| **Speech translation** | Speech in one language, text or speech in another | A customer calling in Hindi or Spanish |
| **Real-time voice agents** | Low-latency speech-in, speech-out conversation with a model (see the **Voice Live** API and real-time audio models in Foundry) | A full voice version of the copilot |

### Example: a support call becomes a ticket

This is the classic **call-centre pattern**: transcribe, then summarise.

```mermaid
flowchart TB
  A["Recorded support call<br/>audio file in Blob Storage"] --> B["Azure AI Speech<br/>transcription with speakers"]
  B --> C["Mask private data<br/>card numbers, addresses"]
  C --> D["Chat model<br/>summary plus the support form as JSON"]
  D --> E["Code checks<br/>order number exists, fields valid"]
  E --> F["Ticket in the queue<br/>with transcript link"]
```

```python
# transcribe_and_summarise.py  (shape only)
import azure.cognitiveservices.speech as speechsdk

speech_config = speechsdk.SpeechConfig(subscription="<from Key Vault>", region="<your-region>")
# In production prefer Entra ID auth for Speech; see the Speech docs for token-based setup.
speech_config.speech_recognition_language = "en-GB"

audio_config = speechsdk.audio.AudioConfig(filename="call_0412.wav")
recognizer = speechsdk.SpeechRecognizer(speech_config=speech_config, audio_config=audio_config)

lines = []
def on_recognized(evt):
    if evt.result.reason == speechsdk.ResultReason.RecognizedSpeech:
        lines.append(evt.result.text)

recognizer.recognized.connect(on_recognized)
done = False
def stop(evt):
    global done
    done = True
recognizer.session_stopped.connect(stop)
recognizer.canceled.connect(stop)

recognizer.start_continuous_recognition()
while not done:
    pass                                   # in real code: an event, not a busy loop
recognizer.stop_continuous_recognition()

transcript = "\n".join(lines)
# Next: mask private data, then send `transcript` to the chat model with the
# same strict JSON schema as the text ticket from Chapter 1.
```

For **recorded calls at scale**, use **batch transcription** instead: you point it at audio files in Blob Storage, it processes them asynchronously, and returns transcripts with speaker labels and timestamps. Short code examples go out of date quickly, so follow the current Speech "batch transcription" quickstart on Microsoft Learn.

> **Real-world scenario:** A support centre handles 2,000 calls a day. Agents spend about three minutes after each call writing notes. Transcription plus a summary model drafts the notes; the agent checks and edits. If that saves even two minutes per call, that's over **60 hours of agent time a day**. And the transcripts become searchable knowledge for [RAG](#azure-rag-search): "what are customers saying about the new filter?"

> **Watch out!** **Consent and disclosure.** Recording and transcribing calls is regulated in many countries. Tell callers the call is recorded and processed, follow your legal team's rules on retention, and never use voices to build a synthetic voice without explicit written consent (Microsoft's own custom neural voice has strict access and consent requirements for this reason).

### Text to speech: the copilot answers out loud

```python
# speak_reply.py  (shape only)
import azure.cognitiveservices.speech as speechsdk

speech_config = speechsdk.SpeechConfig(subscription="<from Key Vault>", region="<your-region>")
speech_config.speech_synthesis_voice_name = "en-GB-SoniaNeural"   # pick from the voice gallery
synth = speechsdk.SpeechSynthesizer(speech_config=speech_config)

ssml = """
<speak version="1.0" xml:lang="en-GB">
  <voice name="en-GB-SoniaNeural">
    I'm sorry about the rattling fan, Priya.
    <break time="300ms"/>
    Your replacement request <emphasis>has been opened</emphasis>.
  </voice>
</speak>"""
synth.speak_ssml_async(ssml).get()
```

> **Try this yourself:** Pick three voices from the Speech voice gallery in the Foundry portal, and play the same AirPure apology in each. Which one sounds *sincere*? Voice choice matters more for customer trust than most teams expect.

## Part 5: Reading paper, Document Intelligence and Content Understanding

### Document Intelligence: the form-reading specialist

Invoices, receipts, ID documents, contracts, delivery notes: business runs on forms. **Azure AI Document Intelligence** (formerly Form Recognizer) reads them and returns **structured fields with confidence scores**.

| Model type | What it does | AirPure use |
|---|---|---|
| **Read** | Text and handwriting with positions | Any scanned letter |
| **Layout** | Text plus tables, headings and selection marks; can output Markdown | Turning product manuals into clean chunks for [RAG](#azure-rag-search) |
| **Prebuilt** (invoice, receipt, ID and others) | Ready-made field extraction | Customer invoices: order number, date, total |
| **Custom extraction** | Train on a few labelled samples of *your* forms | The AirPure warranty registration card |
| **Custom classification** | Sort mixed documents by type | "Is this PDF an invoice, a receipt or a letter?" |

```python
# read_invoice.py  (shape only)
from azure.ai.documentintelligence import DocumentIntelligenceClient
from azure.ai.documentintelligence.models import AnalyzeDocumentRequest
from azure.identity import DefaultAzureCredential

client = DocumentIntelligenceClient(
    endpoint="https://<your-docintel-resource>.cognitiveservices.azure.com/",
    credential=DefaultAzureCredential(),
)

with open("scanned_invoice.pdf", "rb") as f:
    poller = client.begin_analyze_document("prebuilt-invoice", body=f)
result = poller.result()

for doc in result.documents:
    fields = doc.fields
    invoice_id = fields.get("InvoiceId")
    total = fields.get("InvoiceTotal")
    print(invoice_id.content if invoice_id else None, invoice_id.confidence if invoice_id else None)
    print(total.content if total else None, total.confidence if total else None)
```

Now use those **confidence scores**. They're the specialist's superpower:

```python
REVIEW_THRESHOLD = 0.85   # tune on YOUR documents, using a labelled test set

def route(field):
    if field is None:
        return "MISSING"
    return "AUTO" if field.confidence >= REVIEW_THRESHOLD else "HUMAN_REVIEW"
```

> **Aha!** A specialist service tells you **how sure it is** about each field. An LLM's self-reported confidence is just more generated text. When you need a reliable "should a human check this?" signal, specialists win.

### Content Understanding: the newer, multimodal middle ground

**Azure Content Understanding** (part of Foundry Tools) is Microsoft's newer service for turning **documents, images, audio and video** into structured output you define. It combines specialist extraction with generative AI. You describe the fields you want (a schema, an "analyzer"), and it returns them, often with grounding back to where each value came from.

Think of it as sitting **between** Document Intelligence (precise, fixed models) and a raw multimodal LLM (flexible, but you build all the plumbing).

Status changes quickly here. Some capabilities have reached general availability while others are in preview, and features differ by region. **Check the current Content Understanding page on Microsoft Learn** before you design around it.

| Need | Good first choice |
|---|---|
| High-volume standard invoices and receipts | Document Intelligence prebuilt models |
| Your own fixed form layout | Document Intelligence custom extraction |
| Mixed documents, images, audio and video into one schema | Content Understanding |
| One-off reasoning ("does this letter threaten legal action?") | A chat model over the extracted text |

> **Watch out!** **Poor scans hurt every option.** Crooked, low-resolution, shadowed or stained pages lower OCR accuracy, and the errors flow downstream silently. Check page quality (resolution, skew) at upload, ask for a re-scan when it's bad, and track accuracy *per document source* so you notice when one supplier's scanner gets worse.

## Part 6: Words across languages, Language and Translator

Two more specialists worth knowing, briefly:

- **Azure AI Language:** sentiment analysis, key phrases, named entities, **PII detection and redaction**, summarisation and conversational language understanding. For AirPure, the **PII detection** is the star: mask names, emails, phone numbers and addresses in transcripts *before* storing or sending them anywhere.
- **Azure AI Translator:** text and document translation in many languages, with custom glossaries so "AirPure 300" is never translated into something silly.

> **Aha!** Modern chat models can do sentiment and translation too. So why use the specialists? **Volume, cost, consistency and compliance.** Running sentiment over a million reviews a month with a dedicated model is far cheaper and more consistent than asking a large LLM a million times.

## Part 7: When prebuilt isn't enough, custom models

Eventually you'll hit a problem no prebuilt service solves well. Before you reach for training, climb this ladder **in order**, and stop at the first step that passes your evaluation:

```mermaid
flowchart TB
  A["1 · Better prompt plus structured output"] --> B["2 · Add examples in the prompt<br/>few-shot"]
  B --> C["3 · Add RAG<br/>if the model lacks knowledge that changes"]
  C --> D["4 · A small classic ML model<br/>if it is a narrow label at huge volume"]
  D --> E["5 · Fine-tune a model<br/>stable task, many examples, cost or speed still too high"]
```

| The problem | The right fix | Why |
|---|---|---|
| The model doesn't know your return policy | **RAG** | Facts change; RAG reads the current version |
| The output format is inconsistent | **Prompt plus structured output** | Strict schemas fix shape, not training |
| You need "priority: low/medium/high" on 50,000 tickets a day | **Classic ML or a fine-tuned small model** | Cheap, fast and consistent at volume |
| A very specific writing style the prompt can't capture | **Fine-tuning** | Style and format are learnable |
| The model gives unsafe answers | **Guardrails** ([Chapter 6](#azure-production)) | Never fix safety with training alone |

> **Watch out!** **Fine-tuning does not teach facts reliably.** If you fine-tune on last month's policies, the model will confidently quote last month's policies forever. Facts belong in RAG. Behaviour and style belong in fine-tuning.

### Option A: a classic ML model with Azure Machine Learning

Not everything needs an LLM. Predicting **ticket priority** from a few features (product, issue type, repeat customer, words like "fire" or "smoke") is a classic classification problem. A small model trained on your historical tickets can be **faster, cheaper and easier to explain** than any LLM.

**Azure Machine Learning** is the platform for this: workspaces, compute, experiment tracking with MLflow, a **model registry**, pipelines, and **managed online endpoints** to serve models over HTTPS.

#### Train locally with scikit-learn

```python
# train_priority.py  (shape only)
import mlflow, mlflow.sklearn
import pandas as pd
from sklearn.pipeline import make_pipeline
from sklearn.feature_extraction.text import TfidfVectorizer
from sklearn.linear_model import LogisticRegression
from sklearn.model_selection import train_test_split
from sklearn.metrics import classification_report

df = pd.read_csv("historical_tickets.csv")         # columns: text, priority (labelled by agents)
X_train, X_test, y_train, y_test = train_test_split(df.text, df.priority, test_size=0.2,
                                                    stratify=df.priority, random_state=42)

model = make_pipeline(TfidfVectorizer(ngram_range=(1, 2), min_df=3),
                      LogisticRegression(max_iter=1000, class_weight="balanced"))

with mlflow.start_run():
    model.fit(X_train, y_train)
    print(classification_report(y_test, model.predict(X_test)))   # look at recall for "high"!
    mlflow.sklearn.log_model(model, artifact_path="model", registered_model_name="ticket-priority")
```

#### Deploy it to a managed online endpoint

```python
# deploy_priority.py  (shape only: azure-ai-ml SDK v2)
from azure.ai.ml import MLClient
from azure.ai.ml.entities import ManagedOnlineEndpoint, ManagedOnlineDeployment
from azure.identity import DefaultAzureCredential

ml = MLClient(DefaultAzureCredential(), "<subscription-id>", "<resource-group>", "<workspace>")

endpoint = ManagedOnlineEndpoint(name="ticket-priority", auth_mode="aad_token")
ml.online_endpoints.begin_create_or_update(endpoint).result()

model = ml.models.get(name="ticket-priority", label="latest")
deployment = ManagedOnlineDeployment(
    name="blue",
    endpoint_name="ticket-priority",
    model=model,                      # an MLflow model needs no scoring script
    instance_type="<a small CPU SKU>",
    instance_count=1,
)
ml.online_deployments.begin_create_or_update(deployment).result()

endpoint.traffic = {"blue": 100}
ml.online_endpoints.begin_create_or_update(endpoint).result()
```

> **Aha!** Notice the deployment is called **"blue"**. Managed endpoints support **blue-green deployments**: deploy a new "green" model next to it, send it 10% of traffic, compare, then switch. That's how you update models without a scary big-bang release.

#### MLOps in one breath

- **Track** every experiment (data version, code version, metrics) with MLflow in the workspace.
- **Register** models with versions and tags; never deploy a file from someone's laptop.
- **Automate** training and evaluation in Azure ML pipelines, triggered from GitHub Actions or Azure DevOps.
- **Monitor** data drift and accuracy in production; retrain when the world changes (new product launches change ticket language).
- For LLM-based flows, Azure ML and Foundry also offer **prompt flow** for building, evaluating and deploying prompt pipelines. Many teams now do this in code with Agent Framework plus Foundry evaluations, but you'll meet prompt flow in existing projects.

### Option B: fine-tuning a model in Microsoft Foundry

Microsoft Foundry supports **fine-tuning** for selected models: you upload examples (input and ideal output), train, and deploy your custom version. Which models and methods are available (supervised fine-tuning, preference tuning, reinforcement fine-tuning, distillation) varies by model and region, so check the current Foundry fine-tuning docs.

When does fine-tuning pay off? When **all** of these are true:

| Condition | AirPure check |
|---|---|
| The task is **narrow and stable** | Classifying ticket intent into 12 fixed categories: yes |
| You have **hundreds to thousands of good examples** | Two years of agent-labelled tickets: yes |
| Prompting a strong model already **works**, but is too slow or costly at volume | 50,000 tickets a day on a large model: yes |
| You can **measure** the result on a held-out test set | Yes, with the eval set from [Chapter 6](#azure-production) |

A powerful pattern here is **distillation**: use a big model to label (and humans to check) thousands of examples, then fine-tune a **small** model to match it. You get most of the quality at a fraction of the cost and latency.

> **Watch out!** Fine-tuned deployments can carry **hosting costs** even when idle, depending on the deployment type. Read the pricing page for your model and deployment type before you leave one running, and compare the total against simply prompting a small base model.

## The multimodal architecture at a glance

Here's how photos, calls and scanned invoices flow through AirPure's copilot. Every box with an icon is a real Azure service, shown with Microsoft's official architecture icon. Click **Enlarge** to see it full screen.

```mermaid
flowchart TB
  IN["Customer ticket<br/>text, photo, call or scanned invoice"] --> FN["Intake<br/>Azure Functions"]
  FN --> BL["Blob Storage<br/>photos, audio, scans"]
  FN --> V["Azure AI Vision<br/>OCR on serial labels"]
  FN --> MM["Foundry Models<br/>multimodal model reads the photo"]
  FN --> SP["Azure AI Speech<br/>call transcription"]
  FN --> DI["Document Intelligence<br/>prebuilt invoice model"]
  FN --> LG["AI Language<br/>mask personal data"]
  MM --> CS["Content Safety"]
  DI --> Q["Service Bus<br/>route by confidence score"]
  Q --> ML["Azure Machine Learning<br/>priority classifier endpoint"]
```

## Part 8: The master decision table, which service for which job

Pin this one to your wall:

| Job | First choice | Second choice | Avoid |
|---|---|---|---|
| Describe or judge a photo | Multimodal chat model | AI Vision caption and tags | Training a custom model first |
| Read exact text from an image | AI Vision Read (OCR) | Document Intelligence Read | Asking an LLM to "transcribe" serial numbers |
| Standard invoices and receipts at scale | Document Intelligence prebuilt | Content Understanding | A raw LLM over the PDF |
| Your own fixed form | Document Intelligence custom extraction | Content Understanding | Prompt-only extraction at volume |
| Mixed media into one schema | Content Understanding | Specialists plus an LLM | Building it all by hand |
| Transcribe calls | Speech batch transcription | Fast transcription | A chat model for raw audio at volume |
| Live voice assistant | Speech plus real-time voice APIs in Foundry | Speech-to-text, then chat, then text-to-speech | Long batch pipelines |
| Mask private data | AI Language PII detection | Regex for known formats, as a second layer | Hoping the LLM ignores it |
| Translate with brand terms | Translator with a custom glossary | Chat model | Unchecked machine translation for legal text |
| Narrow label at huge volume | Classic ML in Azure ML, or a fine-tuned small model | Small chat model | A large model on every item |
| Answers from changing knowledge | RAG ([Chapter 3](#azure-rag-search)) | | Fine-tuning facts in |

## Part 9: Cost and latency, the physics of multimodal

| Input type | Cost driver | Latency | Tip |
|---|---|---|---|
| Images to an LLM | Image tokens (grows with resolution) | Seconds | Resize; low-detail where possible; cache by image hash |
| OCR and Document Intelligence | Per page | About a second to tens of seconds per document | Batch overnight when nobody's waiting |
| Speech to text | Per audio hour | Real time, or batch | Batch for recordings; real time only when someone is listening |
| Text to speech | Per character | Starts quickly when streamed | Cache common phrases ("Thanks for calling AirPure") |
| Custom ML endpoint | Compute hours (always on) | Milliseconds | Right-size the instance; autoscale |
| Fine-tuned model | Training plus hosting plus tokens | Like the base model | Compare total cost against a small base model |

Never guess prices. They change, and they differ by region and deployment type. Use the **Azure pricing calculator** and each service's pricing page, and record **cost per ticket** in your own telemetry ([Chapter 6](#azure-production)).

> **Real-world scenario:** A team sends every invoice PDF, all 20 pages, straight to a large multimodal model. The bill shocks everyone. They switch to Document Intelligence for extraction (per page, cheap) and send only the extracted fields to a small model for the "does this look odd?" check. Cost drops sharply, and accuracy goes *up*, because the specialist reads numbers more reliably.

The same invoice job, before and after the switch:

```mermaid
flowchart TB
  subgraph before["Before · one giant call"]
    pdf1["Invoice PDF, all 20 pages"] --> big["Large multimodal model"]
  end
  subgraph after["After · the specialist extracts, the generalist reasons"]
    pdf2["Invoice PDF"] --> di["Document Intelligence<br/>prebuilt invoice, priced per page"]
    di --> fld["Extracted fields<br/>with confidence scores"]
    fld --> sm["Small model<br/>does this look odd?"]
  end
```

## Part 10: Pitfalls hall of fame

| Pitfall | What happens | Do instead |
|---|---|---|
| **Private data in images** | Photos show faces, home addresses on parcels, other people | Detect and blur faces and labels before storage; keep only what you need; short retention |
| **Audio without consent** | Legal risk, loss of trust | Disclose recording; follow your retention policy; mask PII in transcripts |
| **Poor scans** | OCR errors silently corrupt data | Check quality at upload; ask for re-scans; track accuracy per source |
| **LLM "reads" exact codes** | Plausible but wrong serial numbers | OCR, then a regex, then an exact lookup |
| **Trusting LLM confidence** | "I'm 95% sure" means nothing | Use specialist confidence scores, or compute confidence in code |
| **Fine-tuning to add facts** | Out-of-date answers, said confidently | RAG for facts; fine-tune for behaviour |
| **One giant multimodal call** | Slow, costly, hard to debug | Specialists extract; the LLM reasons over the extracted data |
| **Custom model with no monitoring** | Accuracy decays as products and language change | Drift monitoring plus scheduled re-evaluation |

## Mini-challenges

> **Mini-challenge 1 · The no-words ticket:** Build a small script that takes a photo, a voice note and a scanned invoice for the same complaint, and produces **one** support form (summary, product, order number, issue type, priority, mood). Which fields came from which input? Store that as `source: "photo" | "audio" | "invoice"` next to each field.

> **Mini-challenge 2 · Specialist versus generalist:** Take ten photos of product labels. Read the serial numbers with AI Vision OCR, and separately with a multimodal LLM. Count exact matches. Which won, and by how much?

> **Mini-challenge 3 · Right-size it:** You get 50,000 tickets a day and need a priority label. Sketch two designs: (a) a large chat model on every ticket; (b) a classic ML model in Azure ML, with a chat model only for low-confidence cases. Which numbers would you collect to choose between them?

> **Mini-challenge 4 · Privacy first:** Run a call transcript through AI Language PII detection. What did it catch? What did it miss? Add a regex layer for AirPure order numbers if your policy says those are sensitive.

### Check yourself

1. When should you use OCR instead of a multimodal LLM?
2. Why are Document Intelligence confidence scores more useful than an LLM saying "I'm sure"?
3. Name two things fine-tuning is **not** for.
4. What does a "blue-green" deployment on a managed online endpoint let you do?
5. What's the first thing to do when OCR accuracy suddenly drops for one customer?

Next: [Chapter 6 · Production-ready and bulletproof](#azure-production), where we lock all of this down with Content Safety, security, evaluation and cost control.

## Sources

- Microsoft Learn, *What is Azure AI Vision? / Image Analysis*: https://learn.microsoft.com/azure/ai-services/computer-vision/
- Microsoft Learn, *Azure AI Speech documentation* (speech to text, batch transcription, text to speech, voice gallery): https://learn.microsoft.com/azure/ai-services/speech-service/
- Microsoft Learn, *Azure AI Document Intelligence documentation*: https://learn.microsoft.com/azure/ai-services/document-intelligence/
- Microsoft Learn, *Azure Content Understanding* (Foundry Tools): https://learn.microsoft.com/azure/ai-services/content-understanding/
- Microsoft Learn, *Azure AI Language: PII detection*: https://learn.microsoft.com/azure/ai-services/language-service/personally-identifiable-information/overview
- Microsoft Learn, *Azure AI Translator*: https://learn.microsoft.com/azure/ai-services/translator/
- Microsoft Learn, *Azure Machine Learning: managed online endpoints, MLflow models and the SDK v2*: https://learn.microsoft.com/azure/machine-learning/
- Microsoft Learn, *Fine-tuning in Microsoft Foundry*: https://learn.microsoft.com/azure/foundry/
- Microsoft Learn, *Use vision-enabled chat models* (images as input): https://learn.microsoft.com/azure/foundry/openai/
- Microsoft, *Responsible AI transparency notes for Speech and custom neural voice* (consent requirements)
