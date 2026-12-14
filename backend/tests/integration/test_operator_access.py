from tests.integration.test_auth import add_user, login
from tests.payloads import appointment_payload, contact_payload, kitchen_payload


def test_architect_assignments_related_contacts_and_no_global_clients(client, connection):
    architect = add_user(
        connection,
        role="staff",
        permissions=[
            "dashboard.view",
            "appointments.view",
            "appointments.manage_assigned",
            "kitchens.view",
        ],
    )
    appointments = [
        client.post("/api/v1/appointments", json=appointment_payload()).json() for _ in range(2)
    ]
    kitchen = client.post("/api/v1/kitchen-configurations", json=kitchen_payload()).json()
    other_kitchen = client.post("/api/v1/kitchen-configurations", json=kitchen_payload()).json()
    contact = contact_payload()
    contact["appointment_id"] = appointments[0]["id"]
    response = client.post("/api/v1/leads", json=contact)
    assert response.status_code == 201, response.text
    for kind, id in [("appointments", appointments[0]["id"]), ("kitchens", kitchen["id"])]:
        assert (
            client.post(
                f"/api/v1/admin/assignments/{kind}/{id}",
                json={"assigned_user_id": str(architect.id)},
            ).status_code
            == 200
        )
    assert login(client, role="staff").status_code == 200
    assert len(client.get("/api/v1/admin/appointments?scope=mine").json()) == 1
    assert len(client.get("/api/v1/admin/appointments?scope=all").json()) == 2
    assert (
        client.get(f"/api/v1/admin/appointments/{appointments[0]['id']}").json()["leads"][0][
            "phone"
        ]
        == contact["phone"]
    )
    assert client.get("/api/v1/admin/leads").status_code == 403
    assert client.get(f"/api/v1/admin/leads/{response.json()['id']}").status_code == 403
    assert (
        client.patch(
            f"/api/v1/appointments/{appointments[0]['id']}", json={"notes": "Seguimiento"}
        ).status_code
        == 200
    )
    assert (
        client.patch(
            f"/api/v1/appointments/{appointments[1]['id']}", json={"notes": "No autorizado"}
        ).status_code
        == 403
    )
    assert (
        client.post(
            f"/api/v1/admin/assignments/appointments/{appointments[1]['id']}",
            json={"assigned_user_id": str(architect.id)},
        ).status_code
        == 403
    )
    assert (
        client.patch(
            f"/api/v1/kitchen-configurations/{kitchen['id']}/workflow",
            json={"workflow_status": "in_progress"},
        ).status_code
        == 200
    )
    assert len(client.get("/api/v1/admin/kitchen-configurations?scope=mine").json()) == 1
    assert len(client.get("/api/v1/admin/kitchen-configurations?scope=all").json()) == 2
    assert (
        client.patch(
            f"/api/v1/kitchen-configurations/{other_kitchen['id']}/workflow",
            json={"workflow_status": "completed"},
        ).status_code
        == 403
    )
    assert login(client, email="admin@example.com").status_code == 200
    assert (
        client.post(
            f"/api/v1/admin/assignments/kitchens/{kitchen['id']}",
            json={"assigned_user_id": None},
        ).status_code
        == 200
    )
    assert login(client, role="staff").status_code == 200
    assert (
        client.patch(
            f"/api/v1/kitchen-configurations/{kitchen['id']}/workflow",
            json={"workflow_status": "completed"},
        ).status_code
        == 403
    )


def test_project_view_manage_publish_separation(client, connection):
    add_user(connection, role="staff", permissions=["projects.view", "projects.manage"])
    published = client.post(
        "/api/v1/admin/projects",
        json={"name": "Published", "category": "kitchen_furniture", "status": "published"},
    ).json()
    login(client, role="staff")
    assert client.get("/api/v1/admin/projects").status_code == 200
    assert (
        client.post(
            "/api/v1/admin/projects", json={"name": "Draft", "category": "kitchen_furniture"}
        ).status_code
        == 201
    )
    assert (
        client.post(
            "/api/v1/admin/projects",
            json={"name": "No", "category": "kitchen_furniture", "status": "published"},
        ).status_code
        == 403
    )
    assert (
        client.patch(
            f"/api/v1/admin/projects/{published['id']}",
            json={"name": "No", "category": "kitchen_furniture"},
        ).status_code
        == 403
    )
    assert (
        client.post(
            f"/api/v1/admin/media/projects/{published['id']}/reorder", json={"ids": []}
        ).status_code
        == 403
    )
