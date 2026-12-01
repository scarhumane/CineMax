<?php

require_once __DIR__ . "/admin_lib.php";
require_once __DIR__ . "/admin_stats.php";

admin_api_guard();

// Everything the Subscriptions page shows, in one response.
function subscriptions_payload(): array
{
    $members = admin_load_members();

    // admin_public_member() doesn't pass on subscribed_at, so read it from the raw file here.
    $raw = admin_read_json(admin_users_file(), ["users" => []]);
    $subscribedAt = [];

    foreach ($raw["users"] ?? [] as $user) {
        if (is_array($user)) {
            $subscribedAt[strtolower((string) ($user["username"] ?? ""))] = (string) ($user["subscribed_at"] ?? "");
        }
    }

    foreach ($members as &$member) {
        $member["subscribed_at"] = $subscribedAt[strtolower($member["username"])] ?? "";
    }
    unset($member);

    $payments = admin_payments();

    return [
        "success"  => true,
        "members"  => $members,
        "stats"    => admin_subscription_stats($members, $payments),
        "payments" => array_slice($payments, 0, 200),
    ];
}

$method = $_SERVER["REQUEST_METHOD"] ?? "GET";

if ($method === "GET") {
    try {
        admin_json(subscriptions_payload());
    } catch (RuntimeException $error) {
        error_log("Subscriptions: " . $error->getMessage());
        admin_json(["error" => "Some CineMax data could not be read. Check the files in 03 - Data."], 500);
    }
}

if ($method !== "POST") {
    header("Allow: GET, POST");
    admin_json(["error" => "Unsupported request method."], 405);
}

$input = json_decode(file_get_contents("php://input"), true);
if (!is_array($input) || ($input["action"] ?? "") !== "update") {
    admin_json(["error" => "Invalid request data."], 400);
}

try {
    $username = trim((string) ($input["username"] ?? ""));
    $plan = (string) ($input["plan"] ?? "");
    $period = (string) ($input["billing_period"] ?? "");
    $status = (string) ($input["subscription_status"] ?? "");

    if ($username === "") {
        throw new AdminInputError("A user is required.", 400);
    }

    if ($plan !== "" && !isset(cinemax_plans()[$plan])) {
        throw new AdminInputError("Choose a valid plan.", 400);
    }

    if ($plan === "") {
        $period = "";
        $status = "";
    } else {
        if ($plan === "CineMax Basic") {
            $period = "forever";
        } elseif (!in_array($period, ["monthly", "yearly"], true)) {
            throw new AdminInputError("Choose monthly or yearly billing.", 400);
        }

        if (!in_array($status, ["active", "cancelled", "expired"], true)) {
            throw new AdminInputError("Choose a valid subscription status.", 400);
        }
    }

    admin_mutate_json(admin_users_file(), static function (array &$data) use ($username, $plan, $period, $status): void {
        $users = is_array($data["users"] ?? null) ? $data["users"] : [];
        $index = admin_find_member_index($users, $username);

        $oldPlan = (string) ($users[$index]["subscription_plan"] ?? "");
        $oldPeriod = (string) ($users[$index]["billing_period"] ?? "");
        $oldStatus = (string) ($users[$index]["subscription_status"] ?? "active");

        if ($plan === "") {
            unset(
                $users[$index]["subscription_plan"],
                $users[$index]["billing_period"],
                $users[$index]["subscription_status"]
            );
        } else {
            $users[$index]["subscription_plan"] = $plan;
            $users[$index]["billing_period"] = $period;
            $users[$index]["subscription_status"] = $status;

            if (($users[$index]["subscribed_at"] ?? "") === "") {
                $users[$index]["subscribed_at"] = gmdate("c");
            }
        }

        // Free or empty plans carry no payment details (same rule as the Users page).
        if ($plan === "" || $plan === "CineMax Basic") {
            unset(
                $users[$index]["payment_method"],
                $users[$index]["customer_name"],
                $users[$index]["payment_reference"]
            );
        }

        // Keep the due date right: a new or reactivated paid plan starts a fresh billing period.
        if ($plan !== "" && $plan !== "CineMax Basic" && $status === "active") {
            $due = (string) ($users[$index]["next_charge"] ?? "");
            if ($due === "" || $oldPlan !== $plan || $oldPeriod !== $period || $oldStatus !== "active") {
                $users[$index]["next_charge"] = cinemax_next_charge_date($period);
            }
        } elseif ($plan === "" || $plan === "CineMax Basic") {
            unset($users[$index]["next_charge"]);
        }

        $data["users"] = $users;
    }, ["users" => []]);

    admin_log("subscription_updated", $username, $plan === "" ? "no plan" : $plan . " (" . $status . ")");

    admin_json(subscriptions_payload());
} catch (AdminInputError $error) {
    admin_json(["error" => $error->getMessage()], $error->getCode() ?: 400);
} catch (RuntimeException $error) {
    error_log("Subscriptions: " . $error->getMessage());
    admin_json(["error" => "Unable to save the change."], 500);
}