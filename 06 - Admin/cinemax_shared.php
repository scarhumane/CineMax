<?php

/* the admin dashboard AND the user-facing pages
   (billing, reviews, watchlist, homepage). */

function cinemax_data_file(string $name): string
{
    return __DIR__ . "/../03 - Data/" . $name;
}

/* ---------- Settings ---------- */

function cinemax_default_settings(): array
{
    return [
        "maintenance" => [
            "enabled" => false,
            "message" => "CineMax is down for maintenance. Please check back soon.",
        ],
        "signups_enabled" => true,
        "billing_grace_days" => 3,
        "prices" => [
            "CineMax Plus"     => ["monthly" => 199, "yearly" => 990],
            "CineMax Ultimate" => ["monthly" => 249, "yearly" => 1490],
        ],
    ];
}

// Always returns a complete settings array, falling back to defaults for anything missing.
function cinemax_settings(bool $fresh = false): array
{
    static $cache = null;

    if ($cache !== null && !$fresh) {
        return $cache;
    }

    $settings = cinemax_default_settings();
    $file = cinemax_data_file("settings.json");
    $saved = is_readable($file) ? json_decode((string) file_get_contents($file), true) : null;

    if (is_array($saved)) {
        if (is_array($saved["maintenance"] ?? null)) {
            $settings["maintenance"]["enabled"] = ($saved["maintenance"]["enabled"] ?? false) === true;

            $message = $saved["maintenance"]["message"] ?? "";
            if (is_string($message) && trim($message) !== "") {
                $settings["maintenance"]["message"] = trim($message);
            }
        }

        if (is_bool($saved["signups_enabled"] ?? null)) {
            $settings["signups_enabled"] = $saved["signups_enabled"];
        }

        $grace = $saved["billing_grace_days"] ?? null;
        if (is_int($grace) && $grace >= 0 && $grace <= 30) {
            $settings["billing_grace_days"] = $grace;
        }

        foreach (array_keys($settings["prices"]) as $plan) {
            foreach (["monthly", "yearly"] as $period) {
                $value = $saved["prices"][$plan][$period] ?? null;

                if (is_int($value) && $value >= 1 && $value <= 99999) {
                    $settings["prices"][$plan][$period] = $value;
                }
            }
        }
    }

    $cache = $settings;

    return $settings;
}

// Every plan with its price. Basic is always free.
function cinemax_plan_prices(): array
{
    $prices = cinemax_settings()["prices"];

    return [
        "CineMax Basic"    => ["monthly" => 0, "yearly" => 0],
        "CineMax Plus"     => $prices["CineMax Plus"],
        "CineMax Ultimate" => $prices["CineMax Ultimate"],
    ];
}

function cinemax_signups_enabled(): bool
{
    return cinemax_settings()["signups_enabled"];
}

/* ---------- Logs (one JSON object per line) ---------- */

function cinemax_append_line(string $file, array $row): void
{
    $line = json_encode(
        $row,
        JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES | JSON_INVALID_UTF8_SUBSTITUTE
    );

    if ($line !== false) {
        @file_put_contents(cinemax_data_file($file), $line . "\n", FILE_APPEND | LOCK_EX);
    }
}

// What members do on the site: subscribed, review_posted, watchlist_add...
function cinemax_log_event(string $type, string $username, string $detail = ""): void
{
    cinemax_append_line("user_events.jsonl", [
        "t"      => gmdate("c"),
        "type"   => $type,
        "user"   => $username,
        "detail" => $detail,
    ]);
}

// One row per payment. The amount comes from the prices in force at that moment.
function cinemax_log_payment(array $payment): void
{
    $plan = (string) ($payment["plan"] ?? "");
    $period = (string) ($payment["period"] ?? "");

    cinemax_append_line("payments.jsonl", [
        "id"        => bin2hex(random_bytes(6)),
        "t"         => gmdate("c"),
        "username"  => (string) ($payment["username"] ?? ""),
        "email"     => (string) ($payment["email"] ?? ""),
        "plan"      => $plan,
        "period"    => $period,
        "amount"    => cinemax_plan_prices()[$plan][$period] ?? 0,
        "method"    => (string) ($payment["method"] ?? ""),
        "reference" => (string) ($payment["reference"] ?? ""),
        "customer"  => (string) ($payment["customer"] ?? ""),
    ]);
}

/* ---------- Billing, due dates and expiry ---------- */

// Members see a reminder this many days before the due date.
const CINEMAX_DUE_SOON_DAYS = 3;

function cinemax_today(): string
{
    return (new DateTime("now", new DateTimeZone("Asia/Manila")))->format("Y-m-d");
}

// The next due date (Y-m-d) for a monthly or yearly plan, counted from $from (default: today).
// Starts from the 1st of the month so Jan 31 + 1 month can't roll over into March.
function cinemax_next_charge_date(string $period, ?string $from = null): string
{
    $zone = new DateTimeZone("Asia/Manila");
    $start = new DateTime($from ?? "now", $zone);
    $day = (int) $start->format("j");

    $next = new DateTime($start->format("Y-m-01"), $zone);
    $next->modify($period === "yearly" ? "+1 year" : "+1 month");
    $next->setDate((int) $next->format("Y"), (int) $next->format("n"), min($day, (int) $next->format("t")));

    return $next->format("Y-m-d");
}

// Changes one member's record while holding a lock on users.json. Returns false if nothing was saved.
function cinemax_update_user(string $username, callable $change): bool
{
    if ($username === "") {
        return false;
    }

    $handle = @fopen(cinemax_data_file("users.json"), "c+");
    if ($handle === false) {
        return false;
    }

    try {
        if (!flock($handle, LOCK_EX)) {
            return false;
        }

        $data = json_decode((string) stream_get_contents($handle), true);
        if (!is_array($data) || !is_array($data["users"] ?? null)) {
            return false;
        }

        $found = false;
        foreach ($data["users"] as $index => $user) {
            if (is_array($user) && strcasecmp((string) ($user["username"] ?? ""), $username) === 0) {
                $change($data["users"][$index]);
                $found = true;
                break;
            }
        }

        $json = $found ? json_encode($data, JSON_PRETTY_PRINT | JSON_UNESCAPED_SLASHES | JSON_UNESCAPED_UNICODE) : false;
        if ($json === false) {
            return false;
        }

        rewind($handle);
        ftruncate($handle, 0);
        fwrite($handle, $json);
        fflush($handle);
        flock($handle, LOCK_UN);

        return true;
    } finally {
        fclose($handle);
    }
}

/* Where a member stands with their payments:
   free      Basic or no plan, nothing to pay
   inactive  subscription is cancelled or expired
   ok        paid and not due soon
   due_soon  due within a few days
   grace     past the due date, still inside the grace period
   expired   past the grace period */
function cinemax_billing_state(array $record): array
{
    $plan = (string) ($record["subscription_plan"] ?? "");
    $period = (string) ($record["billing_period"] ?? "");
    $status = (string) ($record["subscription_status"] ?? "active");
    $due = (string) ($record["next_charge"] ?? "");

    if ($plan === "" || $plan === "CineMax Basic" || !in_array($period, ["monthly", "yearly"], true)) {
        return ["state" => "free", "days_overdue" => 0, "next_charge" => ""];
    }

    if ($status !== "active") {
        return ["state" => "inactive", "days_overdue" => 0, "next_charge" => $due];
    }

    // Paid members from before due dates existed get one full billing period from now.
    if (!preg_match('/^\d{4}-\d{2}-\d{2}$/', $due)) {
        $due = cinemax_next_charge_date($period);

        cinemax_update_user((string) ($record["username"] ?? ""), static function (array &$user) use ($due): void {
            if (!preg_match('/^\d{4}-\d{2}-\d{2}$/', (string) ($user["next_charge"] ?? ""))) {
                $user["next_charge"] = $due;
            }
        });

        return ["state" => "ok", "days_overdue" => 0, "next_charge" => $due];
    }

    $zone = new DateTimeZone("Asia/Manila");
    $daysLeft = (int) (new DateTime(cinemax_today(), $zone))->diff(new DateTime($due, $zone))->format("%r%a");

    if ($daysLeft > CINEMAX_DUE_SOON_DAYS) {
        return ["state" => "ok", "days_overdue" => 0, "next_charge" => $due];
    }

    if ($daysLeft >= 0) {
        return ["state" => "due_soon", "days_overdue" => 0, "next_charge" => $due];
    }

    $overdue = -$daysLeft;
    $state = $overdue <= cinemax_settings()["billing_grace_days"] ? "grace" : "expired";

    return ["state" => $state, "days_overdue" => $overdue, "next_charge" => $due];
}

// Saves an active subscription as expired. Paying again makes it active.
function cinemax_mark_expired(string $username): void
{
    cinemax_update_user($username, static function (array &$user): void {
        if (($user["subscription_status"] ?? "active") === "active") {
            $user["subscription_status"] = "expired";
            $user["expired_at"] = gmdate("c");
        }
    });
}