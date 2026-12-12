# AI-Powered Review Summaries

Retrieve AI-generated summaries of user reviews for places using the Places API
(New). Review summaries synthesize key elements of user reviews—such as place
attributes and reviewer sentiment—to provide high-level insights.

## Overview

Review summaries are supported in the following endpoints:

-   **Place Details (New):** `GET
    https://places.googleapis.com/v1/places/{place_id}`
-   **Text Search (New):** `POST
    https://places.googleapis.com/v1/places:searchText`
-   **Nearby Search (New):** `POST
    https://places.googleapis.com/v1/places:searchNearby`

> **Note:** Review summaries are not guaranteed for all places and are only
> available in supported languages and regions (e.g., English, Japanese,
> Portuguese, and Spanish across select regions).

## Field Mask Configuration

To receive a review summary, you must explicitly specify the `reviewSummary`
field in the `X-Goog-FieldMask` header:

Endpoint                | Field Mask for Review Summary | Field Mask for Reviews Attribution Link
:---------------------- | :---------------------------- | :--------------------------------------
**Place Details (New)** | `reviewSummary`               | `reviewSummary.reviewsUri`
**Text Search (New)**   | `places.reviewSummary`        | `places.reviewSummary.reviewsUri`
**Nearby Search (New)** | `places.reviewSummary`        | `places.reviewSummary.reviewsUri`

*Note: Requesting the top-level `reviewSummary` or `places.reviewSummary` field
returns all subfields (`text`, `flagContentUri`, `disclosureText`, and
`reviewsUri`).*

## Attribution & Policy Requirements

When displaying an AI-powered review summary in your application, you **must**
include the following attributions returned in the `reviewSummary` response
object:

1.  **Disclosure Text:** Display the localized `disclosureText.text` (e.g.,
    `"Summarized with Gemini"`).
2.  **Reviews Link:** Provide a link to the place's reviews on Google Maps using
    `reviewsUri`.
3.  **Content Reporting:** Provide a way for users to flag inappropriate content
    using `flagContentUri`.

--------------------------------------------------------------------------------

## Usage Examples

### 1. Place Details (New) Request (Primary for a known Place ID)

To fetch a review summary for a specific Google Place ID (e.g.,
`ChIJD2l2k7ZL0YkRC80d-3MV1lM`), send a `GET` request to the Place Details
endpoint.

#### cURL Example

```bash
curl -X GET "https://places.googleapis.com/v1/places/ChIJD2l2k7ZL0YkRC80d-3MV1lM" \
  -H "Content-Type: application/json" \
  -H "X-Goog-Api-Key: YOUR_API_KEY" \
  -H "X-Goog-Maps-Solution-ID: gmp_git_agentskills_v1" \
  -H "X-Goog-FieldMask: id,displayName,reviewSummary"
```

#### JavaScript (`fetch`) Example

```javascript
async function getPlaceReviewSummary(placeId, apiKey) {
  const url = `https://places.googleapis.com/v1/places/${placeId}`;

  const response = await fetch(url, {
    method: 'GET',
    headers: {
      'Content-Type': 'application/json',
      'X-Goog-Api-Key': apiKey,
      'X-Goog-Maps-Solution-ID': 'gmp_git_agentskills_v1',
      'X-Goog-FieldMask': 'id,displayName,reviewSummary'
    }
  });

  if (!response.ok) {
    throw new Error(`HTTP error! status: ${response.status}`);
  }

  const data = await response.json();
  return data;
}
```

#### Response Format

```json
{
  "id": "ChIJD2l2k7ZL0YkRC80d-3MV1lM",
  "displayName": {
    "text": "Dumpling House",
    "languageCode": "en"
  },
  "reviewSummary": {
    "text": {
      "text": "People say this restaurant serves delicious dumplings, noodles, and pork belly buns. They highlight the generous portions, reasonable prices, and quick service. They also like the friendly and accommodating staff.",
      "languageCode": "en-US"
    },
    "flagContentUri": "https://www.google.com/local/review/rap/report?postId=5%401:CAIQACodChtyc19oOnNwOUFtUVhIX1BoTEZjTFg0MmNXNEE%7CCAIQACorChtyc19oOnNwOUFtUVhIX1BoTEZjTFg0MmNXNEESDAikt7HDBhDopLLxAg&d=17924085&t=8",
    "disclosureText": {
      "text": "Summarized with Gemini",
      "languageCode": "en-US"
    },
    "reviewsUri": "https://www.google.com/maps/place//data=!4m4!3m3!1s0x89d14bb69376690f:0x53d61573fb1dcd0b!9m1!1b1"
  }
}
```

--------------------------------------------------------------------------------

### 2. Text Search (New) Request

You can also retrieve review summaries across multiple places returned by a Text
Search query by including `places.reviewSummary` in the field mask.

```bash
curl -X POST "https://places.googleapis.com/v1/places:searchText" \
  -H "Content-Type: application/json" \
  -H "X-Goog-Api-Key: YOUR_API_KEY" \
  -H "X-Goog-Maps-Solution-ID: gmp_git_agentskills_v1" \
  -H "X-Goog-FieldMask: places.id,places.displayName,places.reviewSummary" \
  -d '{
    "textQuery": "coffee shop",
    "locationBias": {
      "circle": {
        "center": {
          "latitude": 40.722630,
          "longitude": -74.001397
        },
        "radius": 500.0
      }
    }
  }'
```

--------------------------------------------------------------------------------

### 3. Nearby Search (New) Request

Similarly, include `places.reviewSummary` in the field mask of a Nearby Search
request.

```bash
curl -X POST "https://places.googleapis.com/v1/places:searchNearby" \
  -H "Content-Type: application/json" \
  -H "X-Goog-Api-Key: YOUR_API_KEY" \
  -H "X-Goog-Maps-Solution-ID: gmp_git_agentskills_v1" \
  -H "X-Goog-FieldMask: places.id,places.displayName,places.reviewSummary" \
  -d '{
    "maxResultCount": 5,
    "locationRestriction": {
      "circle": {
        "center": {
          "latitude": 47.609937,
          "longitude": -122.340714
        },
        "radius": 1000.0
      }
    },
    "includedTypes": ["hotel"],
    "rankPreference": "POPULARITY"
  }'
```

## Response Schema (`reviewSummary`)

Field            | Type            | Description
:--------------- | :-------------- | :----------
`text`           | `LocalizedText` | Contains `text` (the AI-generated review summary string) and `languageCode` (BCP-47 language code).
`disclosureText` | `LocalizedText` | Contains localized `text` (e.g., `"Summarized with Gemini"`) and `languageCode` that must be displayed with the summary.
`reviewsUri`     | `string`        | A URI linking directly to the place's user reviews on Google Maps. Must be included in your attribution.
`flagContentUri` | `string`        | A URI allowing users to report inappropriate content in the summary for removal by Google.
