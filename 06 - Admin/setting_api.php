<?php

require_once __DIR__ . "/admin_lib.php";

admin_api_guard();

$method = $_SERVER["REQUEST_METHOD"] ?? "GET";

try {
    if ($method === "GET") {
        admin_json(["success" => true, "settings" => cinemax_settings(true)]);
    }

    if ($method !== "POST") {
        header("Allow: GET, POST");
        admin_json(["error" => "Unsupported request method."], 405);
    }

    $input = json_decode(file_get_contents("php://input"), true);
    if (!is_array($input)) {
        admin_json(["error" => "Invalid request data."], 400);
    }

    $whole = static function (mixed $value, int $min, int $max, string $label): int {
        $number = filter_var($value, FILTER_VALIDATE_INT);

        if ($number === false || $number < $min || $number > $max) {
            throw new AdminInputError($label . " must be a whole number from " . $min . " to " . $max . ".", 400);
        }

        return $number;
    };

    $message = is_string($input["maintenance_message"] ?? null) ? trim($input["maintenance_message"]) : "";
    if (mb_strlen($message) > 300) {
        throw new AdminInputError("The maintenance message must be 300 characters or fewer.", 400);
    }

    $new = [
        "maintenance" => [
            "enabled" => ($input["maintenance_enabled"] ?? false) === true,
            "message" => $message !== "" ? $message : cinemax_default_settings()["maintenance"]["message"],
        ],
        "signups_enabled"    => ($input["signups_enabled"] ?? false) === true,
        "billing_grace_days" => $whole($input["billing_grace_days"] ?? null, 0, 30, "The grace period"),
        "prices" => [
            "CineMax Plus" => [
                "monthly" => $whole($input["plus_monthly"] ?? null, 1, 99999, "The Plus monthly price"),
                "yearly"  => $whole($input["plus_yearly"] ?? null, 1, 99999, "The Plus yearly price"),
            ],
            "CineMax Ultimate" => [
                "monthly" => $whole($input["ultimate_monthly"] ?? null, 1, 99999, "The Ultimate monthly price"),
                "yearly"  => $whole($input["ultimate_yearly"] ?? null, 1, 99999, "The Ultimate yearly price"),
            ],
        ],
    ];

    $old = cinemax_settings(true);
    $changed = [];

    if ($old["maintenance"]["enabled"] !== $new["maintenance"]["enabled"]) {
        $changed[] = "maintenance " . ($new["maintenance"]["enabled"] ? "on" : "off");
    }
    if ($old["signups_enabled"] !== $new["signups_enabled"]) {
        $changed[] = "sign-ups " . ($new["signups_enabled"] ? "on" : "off");
    }
    if ($old["billing_grace_days"] !== $new["billing_grace_days"]) {
        $changed[] = "grace period";
    }
    if ($old["prices"] !== $new["prices"]) {
        $changed[] = "prices";
    }

    admin_mutate_json(admin_data_path("settings.json"), function (array &$data) use ($new) {
        $data = $new;
    });

    admin_log("settings_updated", "Settings", implode(", ", $changed) ?: "saved");

    admin_json(["success" => true, "settings" => cinemax_settings(true)]);
} catch (AdminInputError $error) {
    admin_json(["error" => $error->getMessage()], $error->getCode());
} catch (RuntimeException $error) {
    error_log("Admin settings API: " . $error->getMessage());
    admin_json(["error" => "Unable to save the settings."], 500);
}