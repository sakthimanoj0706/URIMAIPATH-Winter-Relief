"""Repaired from the original broken scaffold test.

Original intent inspected: the application root returned HTTP 200 with the
plain-text body ``Hello, World!``. The original fixture used the invalid
``pytest.client(app)`` API and imported an ``app`` package that did not exist.
"""


def test_hello_world(client):
    response = client.get("/")
    assert response.status_code == 200
    assert response.text == "Hello, World!"
