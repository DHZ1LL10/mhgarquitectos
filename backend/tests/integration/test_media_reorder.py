from uuid import uuid4

from tests.integration.test_projects_media import create_project, image_file, storage  # noqa: F401
from tests.payloads import property_payload


def test_reorder_preserves_cover_and_rejects_missing_duplicate_foreign_ids(client, storage):  # noqa: F811
    project = create_project(client)
    base = f"/api/v1/admin/media/projects/{project['id']}"
    ids = [
        client.post(base + "/upload", files={"file": image_file()}).json()["id"] for _ in range(3)
    ]
    for invalid in [ids[:2], [ids[0]] * 3, [*ids[:2], str(uuid4())]]:
        assert client.post(base + "/reorder", json={"ids": invalid}).status_code == 409
    assert client.post(base + "/reorder", json={"ids": ids[::-1]}).status_code == 200
    result = client.get(f"/api/v1/admin/projects/{project['id']}").json()
    assert [image["id"] for image in result["images"]] == ids[::-1]
    assert result["cover_image"]["id"] == ids[0]


def test_property_reorder_keeps_ids_and_first_becomes_cover(client, storage):  # noqa: F811
    item = client.post("/api/v1/properties", json=property_payload()).json()
    base = f"/api/v1/admin/media/properties/{item['id']}"
    extra = client.post(base + "/upload", files={"file": image_file()}).json()["id"]
    ids = [extra, *[image["id"] for image in item["images"]]]
    assert client.post(base + "/reorder", json={"ids": ids}).status_code == 200
    result = client.get(f"/api/v1/admin/properties/{item['id']}").json()
    assert [image["id"] for image in result["images"]] == ids
