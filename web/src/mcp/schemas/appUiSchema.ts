export const APP_UI_SCHEMA = {
  $schema: "http://json-schema.org/draft-07/schema#",
  title: "MCP App UI Payload",
  type: "object",
  additionalProperties: true,

  // At least one valid discriminator
  required: ["uiKind"],
  properties: {
    uiKind: {
      type: "string",
      enum: [
        "inputForm",
        "button",
        "mdRenderer",
        "videoRenderer",
        "imageRenderer",
        // Canvas-targeted primitives (Phase 3+).
        "recordView",
        "table",
        "keyValueGrid",
        "composite",
        "quickActions",
        "amsticketdetails",
      ],
    },
    responseType: { type: "string" },
    title: { type: "string" },

    // Optional placement: "chat" (default) or "canvas". The SSE router uses
    // this to decide whether to land the payload in the chat thread or the
    // canvas pane (AMS layout).
    placement: { type: "string", enum: ["chat", "canvas"] },

    // data can be object (inputForm, recordView, kvg, composite, table, qa) or array (button); shape constrained per uiKind in allOf
    data: { anyOf: [{ type: "object" }, { type: "array" }] },

    // legacy support
    fields: {
      type: "array",
      items: { $ref: "#/$defs/formField" },
    },
  },

  $defs: {
    // 🔹 Reusable field schema
    formField: {
      type: "object",
      required: ["type"],
      properties: {
        type: {
          type: "string",
          enum: [
            "text",
            "password",
            "checkbox",
            "multiselect",
            "documentViewer",
            "document",
            "button",
          ],
        },
        label: { type: "string", minLength: 1, pattern: "\\S" },
        name: { type: "string", minLength: 1, pattern: "\\S" },
        placeholder: { type: "string" },
        required: { type: "boolean" },
        url: { type: "string", minLength: 1 },
        src: { type: "string", minLength: 1 },
        fileName: { type: "string" },
        fileType: { type: "string" },
        viewer: { type: "string", enum: ["auto", "office", "google"] },
        height: { type: "number", minimum: 240 },
        downloadUrl: { type: "string", minLength: 1 },
        documents: {
          type: "array",
          minItems: 1,
          items: {
            type: "object",
            properties: {
              label: { type: "string" },
              url: { type: "string", minLength: 1 },
              src: { type: "string", minLength: 1 },
              fileName: { type: "string" },
              fileType: { type: "string" },
              viewer: {
                type: "string",
                enum: ["auto", "office", "google"],
              },
              height: { type: "number", minimum: 240 },
              downloadUrl: { type: "string", minLength: 1 },
            },
            anyOf: [{ required: ["url"] }, { required: ["src"] }],
            additionalProperties: true,
          },
        },

        data: {
          anyOf: [
            {
              type: "array",
              items: {
                type: "object",
                required: ["label"],
                properties: {
                  label: { type: "string", minLength: 1 },
                  value: { type: "string" },
                },
                additionalProperties: false,
              },
            },
            {
              type: "object",
              additionalProperties: true,
            },
          ],
        },
      },

      // ✅ no duplication here now
      anyOf: [{ required: ["label"] }, { required: ["name"] }],
    },

    // 🔹 Input form structure
    inputFormData: {
      type: "object",
      required: ["fields"],
      properties: {
        fields: {
          type: "array",
          minItems: 1,
          items: { $ref: "#/$defs/formField" },
        },
      },
    },

    // 🔹 Video item
    videoItem: {
      type: "object",
      required: ["url"],
      properties: {
        heading: { type: "string" },
        url: { type: "string", minLength: 1 },
      },
      additionalProperties: false,
    },

    // 🔹 Video data
    videoData: {
      type: "object",
      required: ["videos"],
      properties: {
        videos: {
          type: "array",
          minItems: 1,
          items: { $ref: "#/$defs/videoItem" },
        },
      },
    },

    // 🔹 Image item
    imageItem: {
      type: "object",
      required: ["url"],
      properties: {
        heading: { type: "string" },
        url: { type: "string", minLength: 1 },
        alt: { type: "string" },
      },
      additionalProperties: false,
    },

    // 🔹 Image data
    imageData: {
      type: "object",
      required: ["images"],
      properties: {
        images: {
          type: "array",
          minItems: 1,
          items: { $ref: "#/$defs/imageItem" },
        },
      },
    },

    // 🔹 Button item
    buttonItem: {
      type: "object",
      required: ["label", "action"],
      properties: {
        label: { type: "string", minLength: 1 },
        action: { type: "string", enum: ["invokeTool", "refresh"] },
        value: { type: "string" },
        Value: { type: "string" },
        "tool-name": { type: "string" },
      },
      additionalProperties: true,
    },

    // 🔹 Button data
    buttonData: {
      anyOf: [
        {
          type: "array",
          minItems: 1,
          items: { $ref: "#/$defs/buttonItem" },
        },
        {
          type: "object",
          minProperties: 1,
        },
      ],
    },

    // ====================================================================
    // Shared primitives for canvas uiKinds (recordView / table / kvg / qa)
    // ====================================================================

    // Semantic tone driving chip colors. FE owns the palette; agents only
    // declare intent.
    tone: {
      type: "string",
      enum: ["neutral", "info", "success", "warning", "danger"],
    },

    // A cell value used by both `table` rows and `keyValueGrid` items. Can
    // be a plain string OR a typed object with optional chip styling.
    cellValue: {
      anyOf: [
        { type: "string" },
        { type: "number" },
        { type: "boolean" },
        { type: "null" },
        {
          type: "object",
          required: ["kind"],
          properties: {
            kind: { type: "string", enum: ["text", "chip"] },
            text: { type: "string" },
            tone: { $ref: "#/$defs/tone" },
          },
          additionalProperties: true,
        },
      ],
    },

    // Suggested user prompt — used by quickActions items and recordView's
    // primaryAction. Click submits `prompt` (falling back to `label`).
    actionItem: {
      type: "object",
      required: ["label"],
      properties: {
        label: { type: "string", minLength: 1 },
        prompt: { type: "string" },
        value: { type: "string" },
      },
      additionalProperties: true,
    },

    // 🔹 recordView — top bar (kicker / title / primaryAction / meta) + body
    recordViewData: {
      type: "object",
      properties: {
        kicker: { type: "string" },
        title: { type: "string" },
        primaryAction: { $ref: "#/$defs/actionItem" },
        meta: {
          type: "array",
          items: {
            type: "object",
            properties: { text: { type: "string" } },
            additionalProperties: true,
          },
        },
        body: {
          type: "array",
          items: { type: "object" }, // each item is itself an MCP UI payload
        },
        description: { type: "string" },
      },
      additionalProperties: true,
    },

    // 🔹 table — column-headed data table
    tableData: {
      type: "object",
      required: ["columns", "rows"],
      properties: {
        columns: {
          type: "array",
          minItems: 1,
          items: {
            type: "object",
            required: ["key", "label"],
            properties: {
              key: { type: "string", minLength: 1 },
              label: { type: "string" },
            },
            additionalProperties: true,
          },
        },
        rows: {
          type: "array",
          items: {
            type: "object",
            additionalProperties: { $ref: "#/$defs/cellValue" },
          },
        },
        emptyText: { type: "string" },
      },
      additionalProperties: true,
    },

    // 🔹 keyValueGrid — labeled values (chips or text)
    keyValueGridData: {
      type: "object",
      required: ["items"],
      properties: {
        items: {
          type: "array",
          minItems: 1,
          items: {
            type: "object",
            required: ["label"],
            properties: {
              label: { type: "string", minLength: 1 },
              value: { $ref: "#/$defs/cellValue" },
            },
            additionalProperties: true,
          },
        },
      },
      additionalProperties: true,
    },

    // 🔹 composite — generic stacker
    compositeData: {
      type: "object",
      required: ["children"],
      properties: {
        children: {
          type: "array",
          items: { type: "object" }, // each child is itself an MCP UI payload
        },
      },
      additionalProperties: true,
    },

    // 🔹 quickActions — suggested prompts
    quickActionsData: {
      type: "object",
      required: ["items"],
      properties: {
        items: {
          type: "array",
          minItems: 1,
          items: { $ref: "#/$defs/actionItem" },
        },
      },
      additionalProperties: true,
    },

    incidentStepOutputData: {
      type: "object",
      required: ["incidentId", "summary"],
      properties: {
        incidentId: { type: "string", minLength: 1 },
        summary: { type: "string", minLength: 1 },
        state: { type: "string" },
        priority: { type: "string" },
        applicationName: { type: "string" },
        category: { type: "string" },
        assignmentGroup: { type: "string" },
        assignedTo: { type: "string" },
        businessService: { type: "string" },
        affectedUsers: { type: "string" },
        linkedChange: { type: "string" },
        firstReported: { type: "string" },
        openedAt: { type: "string" },
        updatedAt: { type: "string" },
        description: { type: "string" },
        responseSla: {
          type: "object",
          properties: {
            label: { type: "string" },
            percent: { type: "number" },
            remainingText: { type: "string" },
          },
          additionalProperties: true,
        },
        resolutionSla: {
          type: "object",
          properties: {
            label: { type: "string" },
            percent: { type: "number" },
            remainingText: { type: "string" },
          },
          additionalProperties: true,
        },
        relatedIncidents: {
          type: "array",
          items: {
            type: "object",
            required: ["incidentId", "summary"],
            properties: {
              incidentId: { type: "string", minLength: 1 },
              summary: { type: "string", minLength: 1 },
              date: { type: "string" },
            },
            additionalProperties: true,
          },
        },
        relatedKnowledgeArticles: {
          type: "array",
          items: {
            type: "object",
            required: ["title"],
            properties: {
              title: { type: "string", minLength: 1 },
              url: { type: "string" },
              summary: { type: "string" },
            },
            additionalProperties: true,
          },
        },
        similarResolvedIncidents: {
          type: "array",
          items: {
            type: "object",
            required: ["incidentId", "summary"],
            properties: {
              incidentId: { type: "string", minLength: 1 },
              priority: { type: "string" },
              summary: { type: "string", minLength: 1 },
              closeCode: { type: "string" },
              resolution: { type: "string" },
              prUrl: { type: "string" },
            },
            additionalProperties: true,
          },
        },
        relatedProblemRecords: {
          type: "array",
          items: {
            type: "object",
            required: ["problemId", "title"],
            properties: {
              problemId: { type: "string", minLength: 1 },
              title: { type: "string", minLength: 1 },
              status: { type: "string" },
              url: { type: "string" },
            },
            additionalProperties: true,
          },
        },
        actions: {
          type: "array",
          items: {
            type: "object",
            required: ["label"],
            properties: {
              label: { type: "string", minLength: 1 },
              prompt: { type: "string" },
              value: { type: "string" },
            },
            additionalProperties: true,
          },
        },
      },
      additionalProperties: true,
    },
  },

  allOf: [
    // inputForm
    {
      if: { properties: { uiKind: { const: "inputForm" } } },
      then: {
        required: ["data"],
        properties: { data: { $ref: "#/$defs/inputFormData" } },
      },
    },

    // button — data OR top-level fields are both valid
    {
      if: { properties: { uiKind: { const: "button" } } },
      then: {
        properties: { data: { $ref: "#/$defs/buttonData" } },
      },
    },

    // video renderer
    {
      if: { properties: { uiKind: { const: "videoRenderer" } } },
      then: {
        required: ["data"],
        properties: { data: { $ref: "#/$defs/videoData" } },
      },
    },

    // image renderer
    {
      if: { properties: { uiKind: { const: "imageRenderer" } } },
      then: {
        required: ["data"],
        properties: { data: { $ref: "#/$defs/imageData" } },
      },
    },

    // form (markdown display)
    {
      if: { properties: { uiKind: { const: "mdRenderer" } } },
      then: {
        required: ["data"],
        properties: {
          data: {
            type: "object",
            required: ["markdown"],
            properties: { markdown: { type: "string" } },
          },
        },
      },
    },

    // recordView
    {
      if: { properties: { uiKind: { const: "recordView" } } },
      then: {
        required: ["data"],
        properties: { data: { $ref: "#/$defs/recordViewData" } },
      },
    },

    // table
    {
      if: { properties: { uiKind: { const: "table" } } },
      then: {
        required: ["data"],
        properties: { data: { $ref: "#/$defs/tableData" } },
      },
    },

    // keyValueGrid
    {
      if: { properties: { uiKind: { const: "keyValueGrid" } } },
      then: {
        required: ["data"],
        properties: { data: { $ref: "#/$defs/keyValueGridData" } },
      },
    },

    // composite
    {
      if: { properties: { uiKind: { const: "composite" } } },
      then: {
        required: ["data"],
        properties: { data: { $ref: "#/$defs/compositeData" } },
      },
    },

    // quickActions
    {
      if: { properties: { uiKind: { const: "quickActions" } } },
      then: {
        required: ["data"],
        properties: { data: { $ref: "#/$defs/quickActionsData" } },
      },
    },

    {
      if: { properties: { uiKind: { const: "amsticketdetails" } } },
      then: {
        required: ["data"],
        properties: { data: { $ref: "#/$defs/incidentStepOutputData" } },
      },
    },

    // fallback (legacy)
    {
      if: {
        properties: { responseType: { const: "ui" } },
        not: { required: ["uiKind"] },
      },
      then: {
        required: ["data"],
        properties: { data: { $ref: "#/$defs/inputFormData" } },
      },
    },
  ],
} as const;
