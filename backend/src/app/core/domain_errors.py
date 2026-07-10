"""Domain-specific error code constants.

Each class groups the error codes for one API domain, using a two-letter
prefix so the frontend can distinguish errors from different subsystems.

Prefix map:
    AR  — Artifacts
    CH  — Chat
    PR  — Project
    US  — Users
    AG  — Agent
    JR  — Journey
    WL  — Worklist
    FL  — Files
    IH  — Integration Hub
    TL  — Tools
    EM  — Enterprise Memory
"""


class ArtifactErrors:
    """Artifact upload / presigned-URL domain (prefix: AR)."""

    UPLOAD_FAILED = "AR_UPLOAD_FAILED"
    SESSION_NOT_FOUND = "AR_SESSION_NOT_FOUND"
    PRESIGNED_URL_FAILED = "AR_PRESIGNED_URL_FAILED"
    MISSING_PARAMS = "AR_MISSING_PARAMS"
    UNAUTHORIZED = "AR_UNAUTHORIZED"


class ChatErrors:
    """Chat session domain (prefix: CH)."""

    SESSION_NOT_FOUND = "CH_SESSION_NOT_FOUND"
    PROJECT_NOT_FOUND = "CH_PROJECT_NOT_FOUND"
    STREAM_FAILED = "CH_STREAM_FAILED"
    ACCESS_DENIED = "CH_ACCESS_DENIED"
    UNAUTHORIZED = "CH_UNAUTHORIZED"
    DATABASE_ERROR = "CH_DATABASE_ERROR"


class ProjectErrors:
    """Project management domain (prefix: PR)."""

    NOT_FOUND = "PR_NOT_FOUND"
    ACCESS_DENIED = "PR_ACCESS_DENIED"
    ALREADY_EXISTS = "PR_ALREADY_EXISTS"
    METADATA_EDIT_DISABLED = "PR_METADATA_EDIT_DISABLED"
    VALIDATION_ERROR = "PR_VALIDATION_ERROR"
    UNAUTHORIZED = "PR_UNAUTHORIZED"
    EXTERNAL_SERVICE_ERROR = "PR_EXTERNAL_SERVICE_ERROR"
    CREATE_FAILED = "PR_CREATE_FAILED"
    UPDATE_FAILED = "PR_UPDATE_FAILED"
    DELETE_FAILED = "PR_DELETE_FAILED"
    RESTORE_FAILED = "PR_RESTORE_FAILED"
    FETCH_FAILED = "PR_FETCH_FAILED"
    LIST_FAILED = "PR_LIST_FAILED"


class UserErrors:
    """User management domain (prefix: US)."""

    TOKEN_INVALID = "US_TOKEN_INVALID"
    NOT_FOUND = "US_NOT_FOUND"
    UNAUTHORIZED = "US_UNAUTHORIZED"
    FETCH_FAILED = "US_FETCH_FAILED"
    VALIDATION_ERROR = "US_VALIDATION_ERROR"


class AgentErrors:
    """Agent build/management domain (prefix: AG)."""

    NOT_FOUND = "AG_NOT_FOUND"
    NOT_READY = "AG_NOT_READY"
    BUILD_FAILED = "AG_BUILD_FAILED"
    REBUILD_FAILED = "AG_REBUILD_FAILED"
    DELETE_FAILED = "AG_DELETE_FAILED"
    ALREADY_EXISTS = "AG_ALREADY_EXISTS"
    UNAUTHORIZED = "AG_UNAUTHORIZED"


class JourneyErrors:
    """Journey domain (prefix: JR)."""

    NOT_FOUND = "JR_NOT_FOUND"
    ACCESS_DENIED = "JR_ACCESS_DENIED"
    UNAUTHORIZED = "JR_UNAUTHORIZED"
    DATABASE_ERROR = "JR_DATABASE_ERROR"


class WorklistErrors:
    """Worklist / task domain (prefix: WL)."""

    NOT_FOUND = "WL_NOT_FOUND"
    INVALID_TASK_TYPE = "WL_INVALID_TASK_TYPE"
    VALIDATION_ERROR = "WL_VALIDATION_ERROR"
    UNAUTHORIZED = "WL_UNAUTHORIZED"
    DATABASE_ERROR = "WL_DATABASE_ERROR"
    FETCH_FAILED = "WL_FETCH_FAILED"


class FileErrors:
    """File system / tree domain (prefix: FL)."""

    NOT_FOUND = "FL_NOT_FOUND"
    ACCESS_DENIED = "FL_ACCESS_DENIED"
    READ_FAILED = "FL_READ_FAILED"
    UNAUTHORIZED = "FL_UNAUTHORIZED"
    VALIDATION_ERROR = "FL_VALIDATION_ERROR"
    FETCH_FAILED = "FL_FETCH_FAILED"


class IntegrationHubErrors:
    """Integration Hub proxy domain (prefix: IH)."""

    UNAVAILABLE = "IH_UNAVAILABLE"
    REQUEST_FAILED = "IH_REQUEST_FAILED"
    UNAUTHORIZED = "IH_UNAUTHORIZED"
    FETCH_FAILED = "IH_FETCH_FAILED"


class ToolErrors:
    """Tools execution domain (prefix: TL)."""

    EXECUTION_FAILED = "TL_EXECUTION_FAILED"
    UNAUTHORIZED = "TL_UNAUTHORIZED"
    VALIDATION_ERROR = "TL_VALIDATION_ERROR"


class EMErrors:
    """Enterprise Memory / knowledge base domain (prefix: EM)."""

    PROJECT_ALREADY_EXISTS = "EM_PROJECT_ALREADY_EXISTS"
    TOKEN_EXCHANGE_FAILED = "EM_TOKEN_EXCHANGE_FAILED"
    SERVICE_NOT_CONFIGURED = "EM_SERVICE_NOT_CONFIGURED"
    INIT_FAILED = "EM_INIT_FAILED"
    INVALID_RESPONSE = "EM_INVALID_RESPONSE"
