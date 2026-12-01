<?php

require_once __DIR__ . "/admin_layout.php";

admin_page_start("Subscriptions", "subscriptions");
?>

<header class="page-head">
    <div>
        <h1>Subscriptions</h1>
        <p class="lede">Who is on which plan, how subscriptions are doing, and every payment received.</p>
    </div>
</header>

<section class="ticket-strip" id="stat-strip" aria-label="Subscription statistics"></section>

<div class="grid-2 section-gap">
    <section class="panel" aria-labelledby="by-plan-heading">
        <h2 id="by-plan-heading">By plan</h2>
        <div class="table-wrap" id="plan-table"></div>
    </section>

    <section class="panel" aria-labelledby="note-heading">
        <h2 id="note-heading">About these numbers</h2>
        <p class="muted note-flush">Monthly value is an estimate: monthly plans count at full price and yearly plans at 1/12.</p>
        <p class="muted note-flush-last">Revenue comes from the payment records below. Changing a plan here does not create a payment.</p>
    </section>
</div>

<section class="panel panel-flush section-gap" aria-label="Subscribers">
    <div class="toolbar">
        <div class="search-field">
            <i data-lucide="search"></i>
            <input type="search" id="member-search" placeholder="Search by username or email"
                   aria-label="Search subscribers" autocomplete="off">
        </div>

        <select id="filter-plan" aria-label="Filter by plan">
            <option value="">All plans</option>
            <option value="CineMax Basic">Basic</option>
            <option value="CineMax Plus">Plus</option>
            <option value="CineMax Ultimate">Ultimate</option>
            <option value="none">No plan</option>
        </select>

        <select id="filter-status" aria-label="Filter by subscription status">
            <option value="">All statuses</option>
            <option value="active">Active</option>
            <option value="cancelled">Cancelled</option>
            <option value="expired">Expired</option>
        </select>

        <span class="muted" id="member-count" aria-live="polite"></span>
    </div>

    <div class="table-wrap" id="member-table" aria-live="polite">
        <p class="empty empty-pad">Loading subscribers…</p>
    </div>
</section>

<section class="panel panel-flush" aria-label="Payment records">
    <div class="toolbar">
        <div class="search-field">
            <i data-lucide="search"></i>
            <input type="search" id="payment-search" placeholder="Search payments by user, email or reference"
                   aria-label="Search payments" autocomplete="off">
        </div>
        <span class="muted" id="payment-count" aria-live="polite"></span>
    </div>

    <div class="table-wrap" id="payment-table" aria-live="polite">
        <p class="empty empty-pad">Loading payments…</p>
    </div>
</section>

<dialog class="dialog" id="plan-dialog" aria-labelledby="plan-title">
    <h2 id="plan-title">Change plan</h2>
    <p id="plan-subtitle"></p>

    <form id="plan-form">
        <div class="form-grid">
            <label class="wide">
                Username
                <input type="text" id="plan-username" readonly>
            </label>
            <label>
                Plan
                <select id="plan-plan">
                    <option value="">No plan</option>
                    <option value="CineMax Basic">CineMax Basic</option>
                    <option value="CineMax Plus">CineMax Plus</option>
                    <option value="CineMax Ultimate">CineMax Ultimate</option>
                </select>
            </label>
            <label>
                Billing period
                <select id="plan-period">
                    <option value="monthly">Monthly</option>
                    <option value="yearly">Yearly</option>
                    <option value="forever">Free (no billing)</option>
                </select>
            </label>
            <label class="wide">
                Subscription status
                <select id="plan-status">
                    <option value="active">Active</option>
                    <option value="cancelled">Cancelled</option>
                    <option value="expired">Expired</option>
                </select>
            </label>
        </div>

        <p class="muted note-small">
            Cancelled or expired subscriptions send the member back to the plan page next time they open the site.
        </p>

        <div class="dialog-actions">
            <button type="button" class="button" id="plan-cancel">Cancel</button>
            <button type="submit" class="button button-primary" id="plan-save">Save changes</button>
        </div>
    </form>
</dialog>

<?php admin_page_end(["subscriptions.js"]); ?>