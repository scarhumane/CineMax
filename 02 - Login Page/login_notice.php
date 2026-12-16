<?php

session_start();

header("Content-Type: application/json; charset=utf-8");
header("Cache-Control: no-store");

// CHECKOUT MESSAGE SHOWN ON THE LOGIN PAGE

$notice = $_SESSION["login_notice"] ?? null;

$maxAgeSeconds = 15 * 60;

// Nothing to show if there is no notice, it is too old, or the user is already logged in.
if (
    !is_array($notice) ||
    ($_SESSION["logged_in"] ?? false) === true ||
    (time() - (int) ($notice["created"] ?? 0)) > $maxAgeSeconds
) {
    unset($_SESSION["login_notice"]);
    echo json_encode(["notice" => null]);
    exit;
}

$allowedPlans = ["CineMax Basic", "CineMax Plus", "CineMax Ultimate"];
$plan = in_array($notice["plan"] ?? "", $allowedPlans, true)
    ? $notice["plan"]
    : "";

$planText = $plan !== "" ? "Your " . $plan . " plan is active." : "Your plan is active.";

$message = $planText . " Log in to start watching.";

echo json_encode([
    "notice" => [
        "type"    => $notice["type"] ?? "plan_active",
        "message" => $message
    ]
]);