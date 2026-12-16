<?php

require_once __DIR__ . "/admin_lib.php";
require_once __DIR__ . "/admin_stats.php";

admin_api_guard();

if (($_SERVER["REQUEST_METHOD"] ?? "GET") !== "GET") {
    header("Allow: GET");
    admin_json(["error" => "Unsupported request method."], 405);
}

// An ISO time as a Manila date (Y-m-d), or null if it can't be read.
function analytics_day(string $iso): ?string
{
    try {
        return (new DateTime($iso, new DateTimeZone("UTC")))
            ->setTimezone(new DateTimeZone("Asia/Manila"))
            ->format("Y-m-d");
    } catch (Exception) {
        return null;
    }
}

// Stops spreadsheet programs from running text that starts like a formula.
function csv_cell(mixed $value): string
{
    $text = (string) $value;

    return preg_match('/^[=+\-@\t\r]/', $text) ? "'" . $text : $text;
}

try {
    $reviews = admin_all_reviews();
    $events = admin_user_events();

    /* ----- CSV report ----- */
    if (isset($_GET["report"])) {
        $zone = new DateTimeZone("Asia/Manila");
        $from = is_string($_GET["from"] ?? null) ? $_GET["from"] : "";
        $to = is_string($_GET["to"] ?? null) ? $_GET["to"] : "";

        $fromDate = DateTime::createFromFormat("!Y-m-d", $from, $zone);
        $toDate = DateTime::createFromFormat("!Y-m-d", $to, $zone);

        if (!$fromDate || !$toDate || $fromDate > $toDate || $fromDate->diff($toDate)->days > 366) {
            header("Content-Type: application/json; charset=utf-8");
            admin_json(["error" => "Choose a valid date range of up to one year."], 400);
        }

        $start = $fromDate->getTimestamp();
        $end = $toDate->getTimestamp() + 86399;

        $members = admin_load_members();
        $activeSubs = 0;
        foreach ($members as $member) {
            if ($member["plan"] !== "" && $member["subscription_status"] === "active") {
                $activeSubs++;
            }
        }

        $payments = array_values(array_filter(
            array_reverse(admin_payments()),
            static fn($p) => (int) strtotime((string) ($p["t"] ?? "")) >= $start && (int) strtotime((string) ($p["t"] ?? "")) <= $end
        ));
        $revenue = array_sum(array_map(static fn($p) => (int) ($p["amount"] ?? 0), $payments));

        $reviewsInRange = array_filter(
            $reviews,
            static fn($r) => (int) strtotime($r["created"]) >= $start && (int) strtotime($r["created"]) <= $end
        );

        $perDay = [];
        for ($day = clone $fromDate; $day <= $toDate; $day->modify("+1 day")) {
            $perDay[$day->format("Y-m-d")] = 0;
        }
        $actions = 0;
        foreach ($events as $event) {
            $time = (int) strtotime((string) ($event["t"] ?? ""));
            $date = analytics_day((string) ($event["t"] ?? ""));
            if ($time >= $start && $time <= $end && $date !== null && isset($perDay[$date])) {
                $perDay[$date]++;
                $actions++;
            }
        }

        header("Content-Type: text/csv; charset=utf-8");
        header('Content-Disposition: attachment; filename="cinemax-report-' . $from . '-to-' . $to . '.csv"');

        $out = fopen("php://output", "w");
        fwrite($out, "\xEF\xBB\xBF");
        $row = static function (array $cells) use ($out): void {
            fputcsv($out, array_map("csv_cell", $cells), ",", "\"", "");
        };

        $row(["CineMax platform report"]);
        $row(["Period", $from . " to " . $to]);
        $row(["Generated", (new DateTime("now", $zone))->format("Y-m-d H:i") . " (Manila)"]);
        $row([]);
        $row(["Summary", "Value"]);
        $row(["Registered users (now)", count($members)]);
        $row(["Active subscriptions (now)", $activeSubs]);
        $row(["Payments in period", count($payments)]);
        $row(["Revenue in period (PHP)", $revenue]);
        $row(["Reviews posted in period", count($reviewsInRange)]);
        $row(["Member actions in period", $actions]);
        $row([]);
        $row(["Top movies (all time)"]);
        $row(["Title", "Reviews", "Average rating", "Watchlist saves"]);
        foreach (admin_popular_movies($reviews, 10) as $movie) {
            $row([$movie["title"], $movie["reviews"], $movie["average"], $movie["saved"]]);
        }
        $row([]);
        $row(["Member actions per day"]);
        $row(["Date", "Actions"]);
        foreach ($perDay as $date => $count) {
            $row([$date, $count]);
        }
        $row([]);
        $row(["Payments in period"]);
        $row(["Date", "Member", "Plan", "Billing", "Amount (PHP)", "Method", "Reference"]);
        foreach ($payments as $payment) {
            $row([
                analytics_day((string) ($payment["t"] ?? "")) ?? "",
                $payment["username"] ?? "",
                $payment["plan"] ?? "",
                $payment["period"] ?? "",
                $payment["amount"] ?? 0,
                $payment["method"] ?? "",
                $payment["reference"] ?? "",
            ]);
        }

        fclose($out);
        exit;
    }

    /* ----- Page data ----- */
    $daily = admin_daily_activity($events, 14);

    $byType = [];
    foreach ($events as $event) {
        $date = analytics_day((string) ($event["t"] ?? ""));
        if ($date !== null && isset($daily[$date])) {
            $type = (string) ($event["type"] ?? "");
            $byType[$type] = ($byType[$type] ?? 0) + 1;
        }
    }
    arsort($byType);

    $types = [];
    foreach ($byType as $type => $count) {
        $types[] = ["label" => admin_event_label((string) $type), "count" => $count];
    }

    $recent = [];
    foreach (array_reverse(array_slice($events, -15)) as $event) {
        $recent[] = [
            "t"      => (string) ($event["t"] ?? ""),
            "user"   => (string) ($event["user"] ?? ""),
            "action" => admin_event_label((string) ($event["type"] ?? "")),
        ];
    }

    $chart = [];
    foreach ($daily as $date => $count) {
        $chart[] = ["date" => $date, "count" => $count];
    }

    admin_json([
        "success" => true,
        "popular" => admin_popular_movies($reviews, 10),
        "daily"   => $chart,
        "types"   => $types,
        "recent"  => $recent,
    ]);
} catch (RuntimeException $error) {
    error_log("Admin analytics: " . $error->getMessage());
    header("Content-Type: application/json; charset=utf-8");
    admin_json(["error" => "Some CineMax data could not be read. Check the files in 03 - Data."], 500);
}