from opentelemetry import trace

tracer = trace.get_tracer("canvas-backend")


def record_session_created(
    *,
    chat_id: str,
    project_id: str,
    project_name: str,
    session_type: str,
    actor_id: str,
    actor_name: str,
) -> None:
    with tracer.start_as_current_span("canvas.session.created") as span:
        span.set_attribute("session.chat_id", chat_id)
        span.set_attribute("session.project_id", project_id)
        span.set_attribute("session.project_name", project_name)
        span.set_attribute("session.session_type", session_type)
        span.set_attribute("session.actor_id", actor_id)
        span.set_attribute("session.actor_name", actor_name)


def record_journey_created(
    *,
    journey_id: str,
    chat_id: str,
    project_id: str,
    project_name: str,
    phase_count: int,
    step_count: int,
    actor_id: str,
    actor_name: str,
) -> None:
    with tracer.start_as_current_span("canvas.journey.created") as span:
        span.set_attribute("journey.journey_id", journey_id)
        span.set_attribute("journey.chat_id", chat_id)
        span.set_attribute("journey.project_id", project_id)
        span.set_attribute("journey.project_name", project_name)
        span.set_attribute("journey.phase_count", int(phase_count))
        span.set_attribute("journey.step_count", int(step_count))
        span.set_attribute("journey.actor_id", actor_id)
        span.set_attribute("journey.actor_name", actor_name)
