<?php

require_once __DIR__ . "/admin_lib.php";

admin_api_guard();

const SETTINGS_DEFAULT_MESSAGE = "CineMax is down for maintenance. Please check back soon.";

function settings_file(): string
{
    return admin_data_path("settings.json");
}

/* ---------- Reading ---------- */

function settings_current(): array
{
    $saved = admin_read_json(settings_file());

    $prices = [
        "CineMax Plus"     => ["monthly" => 199, "yearly" => 990],
        "CineMax Ultimate" => ["monthly" => 249, "yearly" => 1490],
    ];
    foreach (array_keys($prices) as $plan) {
        foreach (["monthly", "yearly"] as $period) {
            $value = $saved["prices"][$plan][$period] ?? null;
            if (is_int($value) && $value >= 1 && $value <= 99999) {
                $prices[$plan][$period] = $value;
            }
        }
    }

    $maintenance = is_array($saved["maintenance"] ?? null) ? $saved["maintenance"] : [];
    $banner = is_array($saved["banner"] ?? null) ? $saved["banner"] : [];
    $message = trim((string) ($maintenance["message"] ?? ""));

    return [
        "maintenance" => [
            "enabled" => ($maintenance["enabled"] ?? false) === true,
            "message" => $message !== "" ? $message : SETTINGS_DEFAULT_MESSAGE,
        ],
        "signups_enabled" => is_bool($saved["signups_enabled"] ?? null) ? $saved["signups_enabled"] : true,
        "billing_grace_days" => (is_int($saved["billing_grace_days"] ?? null) && $saved["billing_grace_days"] >= 0 && $saved["billing_grace_days"] <= 30)
            ? $saved["billing_grace_days"] : 3,
        "prices"          => $prices,
        "banner"          => [
            "enabled" => ($banner["enabled"] ?? false) === true,
            "text"    => (string) ($banner["text"] ?? ""),
        ],
    ];
}

// Newest first. Reads only the end of the file so a big log stays fast.
function settings_recent_errors(int $limit = 80): array
{
    $path = admin_data_path("errors.log");
    if (!is_file($path)) {
        return [];
    }

    $handle = @fopen($path, "rb");
    if ($handle === false) {
        return [];
    }

    if ((int) filesize($path) > 200000) {
        fseek($handle, -200000, SEEK_END);
    }
    $raw = (string) stream_get_contents($handle);
    fclose($handle);

    $entries = [];
    foreach (preg_split('/\r\n|\r|\n/', $raw, -1, PREG_SPLIT_NO_EMPTY) ?: [] as $line) {
        if (preg_match('/^\[([^\]]+)\]\s*(.*)$/', $line, $match)) {
            $entries[] = ["time" => $match[1], "message" => $match[2]];
        } elseif ($entries) {
            $last = count($entries) - 1;
            if (strlen($entries[$last]["message"]) < 1500) {
                $entries[$last]["message"] .= "\n" . $line;
            }
        }
    }

    return array_reverse(array_slice($entries, -$limit));
}

function settings_people(): array
{
    $data = admin_read_json(admin_users_file(), ["users" => []]);
    $people = [];

    foreach ($data["users"] ?? [] as $user) {
        if (is_array($user)) {
            $people[] = [
                "username" => (string) ($user["username"] ?? ""),
                "email"    => (string) ($user["email"] ?? ""),
                "role"     => ($user["role"] ?? "user") === "admin" ? "admin" : "user",
            ];
        }
    }

    usort($people, static fn($a, $b) => ($a["role"] === "admin" ? 0 : 1) <=> ($b["role"] === "admin" ? 0 : 1)
        ?: strcasecmp($a["username"], $b["username"]));

    return $people;
}

function settings_payload(): array
{
    return [
        "success" => true,
        "settings" => settings_current(),
        "errors"   => settings_recent_errors(),
        "people"   => settings_people(),
        "me"       => (string) ($_SESSION["username"] ?? ""),
    ];
}

/* ---------- Requests ---------- */

$method = $_SERVER["REQUEST_METHOD"] ?? "GET";

try {
    if ($method === "GET") {
        admin_json(settings_payload());
    }

    if ($method !== "POST") {
        header("Allow: GET, POST");
        admin_json(["error" => "Unsupported request method."], 405);
    }

    $input = json_decode(file_get_contents("php://input"), true);
    if (!is_array($input) || !is_string($input["action"] ?? null)) {
        admin_json(["error" => "Invalid request data."], 400);
    }

    $action = $input["action"];

    /* ----- Platform settings ----- */
    if ($action === "save_platform") {
        $maintenanceOn = $input["maintenance_enabled"] ?? null;
        $signupsOn = $input["signups_enabled"] ?? null;
        $message = trim(is_string($input["maintenance_message"] ?? null) ? $input["maintenance_message"] : "");

        if (!is_bool($maintenanceOn) || !is_bool($signupsOn)) {
            throw new AdminInputError("Invalid settings.", 400);
        }

        if (strlen($message) > 200) {
            throw new AdminInputError("The maintenance message must be 200 characters or fewer.", 400);
        }

        $grace = $input["billing_grace_days"] ?? null;
        if (!is_int($grace) || $grace < 0 || $grace > 30) {
            throw new AdminInputError("The grace period must be a whole number of days from 0 to 30.", 400);
        }

        $prices = [];
        foreach (["CineMax Plus", "CineMax Ultimate"] as $plan) {
            foreach (["monthly", "yearly"] as $period) {
                $value = $input["prices"][$plan][$period] ?? null;

                if (!is_int($value) || $value < 1 || $value > 99999) {
                    throw new AdminInputError("Prices must be whole numbers from 1 to 99,999.", 400);
                }

                $prices[$plan][$period] = $value;
            }
        }

        admin_mutate_json(settings_file(), static function (array &$data) use ($maintenanceOn, $signupsOn, $message, $prices, $grace): void {
            $data["maintenance"] = [
                "enabled" => $maintenanceOn,
                "message" => $message !== "" ? $message : SETTINGS_DEFAULT_MESSAGE,
            ];
            $data["signups_enabled"] = $signupsOn;
            $data["billing_grace_days"] = $grace;
            $data["prices"] = $prices;
        }, []);

        admin_log("settings_updated", "platform settings");
        admin_json(settings_payload());
    }

    /* ----- Homepage announcement ----- */
    if ($action === "save_banner") {
        $enabled = $input["enabled"] ?? null;
        $text = trim(is_string($input["text"] ?? null) ? $input["text"] : "");

        if (!is_bool($enabled)) {
            throw new AdminInputError("Invalid settings.", 400);
        }
        if (strlen($text) > 200) {
            throw new AdminInputError("The announcement must be 200 characters or fewer.", 400);
        }
        if ($enabled && $text === "") {
            throw new AdminInputError("Write the announcement text before turning it on.", 400);
        }

        admin_mutate_json(settings_file(), static function (array &$data) use ($enabled, $text): void {
            $data["banner"] = ["enabled" => $enabled, "text" => $text];
        }, []);

        admin_log("settings_updated", "homepage announcement");
        admin_json(settings_payload());
    }

    /* ----- Error log ----- */
    if ($action === "clear_errors") {
        $path = admin_data_path("errors.log");

        if (is_file($path) && @file_put_contents($path, "", LOCK_EX) === false) {
            throw new RuntimeException("Unable to clear errors.log");
        }

        admin_log("errors_cleared", "error log");
        admin_json(settings_payload());
    }

    /* ----- Access permissions ----- */
    if ($action === "set_role") {
        $username = trim(is_string($input["username"] ?? null) ? $input["username"] : "");
        $role = (string) ($input["role"] ?? "");
        $me = (string) ($_SESSION["username"] ?? "");

        if ($username === "" || !in_array($role, ["admin", "user"], true)) {
            throw new AdminInputError("Invalid request.", 400);
        }

        if (strcasecmp($username, $me) === 0) {
            throw new AdminInputError("You can't change your own role.", 400);
        }

        admin_mutate_json(admin_users_file(), static function (array &$data) use ($username, $role): void {
            if (!is_array($data["users"] ?? null)) {
                throw new RuntimeException("users.json has an unexpected format.");
            }

            $index = null;
            $admins = 0;

            foreach ($data["users"] as $i => $user) {
                if (!is_array($user)) {
                    continue;
                }
                if (($user["role"] ?? "user") === "admin") {
                    $admins++;
                }
                if (strcasecmp((string) ($user["username"] ?? ""), $username) === 0) {
                    $index = $i;
                }
            }

            if ($index === null) {
                throw new AdminInputError("That user was not found.", 404);
            }

            if ($role === "user" && ($data["users"][$index]["role"] ?? "user") === "admin" && $admins <= 1) {
                throw new AdminInputError("CineMax needs at least one admin.", 400);
            }

            $data["users"][$index]["role"] = $role;
        }, ["users" => []]);

        admin_log("role_changed", $username, "now " . $role);
        admin_json(settings_payload());
    }

    admin_json(["error" => "Unsupported action."], 400);
} catch (AdminInputError $error) {
    admin_json(["error" => $error->getMessage()], $error->getCode() ?: 400);
} catch (RuntimeException $error) {
    error_log("Admin settings API: " . $error->getMessage());
    admin_json(["error" => "Unable to read or save the settings."], 500);
}