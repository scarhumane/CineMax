<?php

require_once __DIR__ . "/admin_lib.php";

admin_api_guard();

$method = $_SERVER["REQUEST_METHOD"] ?? "GET";

try {
    if ($method === "GET") {
        admin_json(["success" => true, "users" => admin_load_members()]);
    }

    if ($method !== "POST") {
        header("Allow: GET, POST");
        admin_json(["error" => "Unsupported request method."], 405);
    }

    $input = json_decode(file_get_contents("php://input"), true);

    if (!is_array($input) || !is_string($input["action"] ?? null)) {
        admin_json(["error" => "Invalid request data."], 400);
    }

    $username = is_string($input["username"] ?? null) ? trim($input["username"]) : "";
    if ($username === "") {
        admin_json(["error" => "A username is required."], 400);
    }

    $field = static fn(string $key): string =>
        is_string($input[$key] ?? null) ? trim($input[$key]) : "";

    /* ----- Suspend, deactivate, reactivate ----- */
    if ($input["action"] === "set_status") {
        $status = $field("account_status");

        if (!in_array($status, ["active", "suspended", "deactivated"], true)) {
            throw new AdminInputError("Choose active, suspended, or deactivated.", 400);
        }

        admin_mutate_json(admin_users_file(), function (array &$data) use ($username, $status) {
            if (!is_array($data["users"] ?? null)) {
                throw new RuntimeException("users.json has an unexpected format.");
            }

            $index = admin_find_member_index($data["users"], $username);
            $data["users"][$index]["account_status"] = $status;
            $data["users"][$index]["status_changed_at"] = gmdate("c");
        });

        $eventType = ["active" => "user_reactivated", "suspended" => "user_suspended", "deactivated" => "user_deactivated"][$status];
        admin_log($eventType, $username);

        admin_json(["success" => true, "users" => admin_load_members()]);
    }

    /* ----- Edit details and subscription ----- */
    if ($input["action"] === "update") {
        $email = $field("email");
        $plan = $field("plan");
        $period = $field("billing_period");
        $subStatus = $field("subscription_status");

        if ($email === "" || strlen($email) > 120 || !filter_var($email, FILTER_VALIDATE_EMAIL)) {
            throw new AdminInputError("Enter a valid email address.", 400);
        }

        if ($plan !== "" && !array_key_exists($plan, cinemax_plans())) {
            throw new AdminInputError("Choose Basic, Plus, Ultimate, or no plan.", 400);
        }

        if ($plan === "") {
            $period = "";
            $subStatus = "";
        } elseif ($plan === "CineMax Basic") {
            $period = "forever";
        } elseif (!in_array($period, ["monthly", "yearly"], true)) {
            throw new AdminInputError("Paid plans are billed monthly or yearly.", 400);
        }

        if ($plan !== "" && !in_array($subStatus, ["active", "cancelled", "expired"], true)) {
            throw new AdminInputError("Choose active, cancelled, or expired for the subscription status.", 400);
        }

        $changes = [];

        admin_mutate_json(
            admin_users_file(),
            function (array &$data) use ($username, $email, $plan, $period, $subStatus, &$changes) {
                if (!is_array($data["users"] ?? null)) {
                    throw new RuntimeException("users.json has an unexpected format.");
                }

                $index = admin_find_member_index($data["users"], $username);

                // The login accepts a username or an email, so neither may be shared.
                foreach ($data["users"] as $other => $user) {
                    if (
                        $other !== $index && is_array($user) && (
                            strcasecmp((string) ($user["email"] ?? ""), $email) === 0
                            || strcasecmp((string) ($user["username"] ?? ""), $email) === 0
                        )
                    ) {
                        throw new AdminInputError("Another account already uses that email.", 409);
                    }
                }

                $user = &$data["users"][$index];

                $oldPlan = (string) ($user["subscription_plan"] ?? "");
                $oldPeriod = (string) ($user["billing_period"] ?? "");
                $oldStatus = (string) ($user["subscription_status"] ?? "active");

                if (strcasecmp((string) ($user["email"] ?? ""), $email) !== 0) {
                    $changes[] = "email";
                }
                if ((string) ($user["subscription_plan"] ?? "") !== $plan) {
                    $changes[] = "plan " . (($user["subscription_plan"] ?? "") ?: "none") . " to " . ($plan ?: "none");
                } elseif ((string) ($user["subscription_status"] ?? "active") !== $subStatus && $plan !== "") {
                    $changes[] = "subscription " . $subStatus;
                }

                $user["email"] = $email;

                if ($plan === "") {
                    unset($user["subscription_plan"], $user["billing_period"], $user["subscription_status"]);
                } else {
                    $user["subscription_plan"] = $plan;
                    $user["billing_period"] = $period;
                    $user["subscription_status"] = $subStatus;
                }

                if ($plan === "" || $plan === "CineMax Basic") {
                    unset($user["payment_method"], $user["customer_name"], $user["payment_reference"]);
                }

                // Keep the due date right: a new or reactivated paid plan starts a fresh billing period.
                if ($plan !== "" && $plan !== "CineMax Basic" && $subStatus === "active") {
                    $due = (string) ($user["next_charge"] ?? "");
                    if ($due === "" || $oldPlan !== $plan || $oldPeriod !== $period || $oldStatus !== "active") {
                        $user["next_charge"] = cinemax_next_charge_date($period);
                    }
                } elseif ($plan === "" || $plan === "CineMax Basic") {
                    unset($user["next_charge"]);
                }

                unset($user);
            }
        );

        admin_log("user_updated", $username, implode(", ", $changes) ?: "details saved");

        admin_json(["success" => true, "users" => admin_load_members()]);
    }

    admin_json(["error" => "Unsupported action."], 400);
} catch (AdminInputError $error) {
    admin_json(["error" => $error->getMessage()], $error->getCode());
} catch (RuntimeException $error) {
    error_log("Admin users API: " . $error->getMessage());
    admin_json(["error" => "Unable to read or save the user data."], 500);
}