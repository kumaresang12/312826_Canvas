import socket

import pytest

http_agent_service = pytest.importorskip("app.services.http_agent_service")


class _FakeSocket:
    def __init__(self):
        self.bind_calls = []

    def __enter__(self):
        return self

    def __exit__(self, exc_type, exc, tb):
        return False

    def bind(self, address):
        self.bind_calls.append(address)

    def getsockname(self):
        return ("127.0.0.1", 54321)


def test_find_free_port_binds_to_loopback(monkeypatch):
    fake_socket = _FakeSocket()
    ctor_calls = []

    def _fake_socket_ctor(*args):
        ctor_calls.append(args)
        return fake_socket

    monkeypatch.setattr(http_agent_service.socket, "socket", _fake_socket_ctor)

    port = http_agent_service._find_free_port()

    assert port == 54321
    assert fake_socket.bind_calls == [("127.0.0.1", 0)]
    assert ctor_calls == [(socket.AF_INET, socket.SOCK_STREAM)]
