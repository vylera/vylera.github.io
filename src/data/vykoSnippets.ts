// Concept examples of where Vyko Lang is going. Most of these do not run yet.
// Keep them under 11 lines of 46 characters, so they fit the home page card.
export const vykoSnippets = [
  {
    file: 'baseline.vko',
    code: `let source = "C:\\Projects"

integrity: createbaseline {
    sourcePath: $source
    recursive: true
} as baseline`,
  },
  {
    file: 'portscan.vko',
    code: `let server = "10.0.0.5"

net: portscan {
    host: $server
    ports: 1..1024
} as scanResult`,
  },
  {
    file: 'concurrent-checks.vko',
    code: `let target = "C:\\Services"

concurrent {
    integrity: monitorbaseline {
        sourcePath: $target
    }
    net: diagnose { host: "db.internal" }
    net: portscan { host: "10.0.0.5" }
} as checks`,
  },
  {
    file: 'pipeline.vko',
    code: `$scanResult.openPorts
    |> filter: port != 443
    |> log: emit {
        level: "warn"
        source: "portscan"
    }`,
  },
  {
    file: 'on-change.vko',
    code: `on: filechange { path: "C:\\App\\app.json" } {
    integrity: monitorbaseline {
        sourcePath: "C:\\App"
    } as alert
}`,
  },
  {
    file: 'dry-run.vko',
    code: `let name = "veyra-inventory"

vyko: plan { dryRun: true }

service: restart {
    name: $name
} as planned`,
  },
  {
    file: 'retry.vko',
    code: `net: diagnose {
    host: "api.internal"
    timeout: 5s
    retries: 3
    onFailure: {
        log: error { message: "api unreachable" }
    }
} as status`,
  },
  {
    file: 'match.vko',
    code: `net: diagnose { host: "db.internal" } as db

match $db.reachable {
    true => log: info { message: "db is up" }
    false => service: restart {
        name: "postgres"
    }
}`,
  },
  {
    file: 'recover.vko',
    code: `on: servicefailure { name: "nginx" } {
    service: restart { name: "nginx" } as fix

    match $fix.status {
        "running" => log: info { fix: $fix }
        _ => notify: team { name: "oncall" }
    }
}`,
  },
  {
    file: 'nightly.vko',
    code: `on: schedule { daily: "02:00" } {
    integrity: monitorbaseline {
        sourcePath: "/etc"
    } as drift

    $drift.changes |> report: save {
        path: "/var/reports/etc.json"
    }
}`,
  },
  {
    file: 'compare.vko',
    code: `let before = "baselines/monday.json"
let after = "baselines/friday.json"

integrity: compare {
    from: $before
    to: $after
} as diff

$diff.added |> log: emit { level: "warn" }`,
  },
  {
    file: 'audit.vko',
    code: `audit: users {
    group: "Administrators"
} as admins

$admins
    |> filter: lastLoginDays > 90
    |> report: table {
        columns: ["name", "lastLoginDays"]
    }`,
  },
  {
    file: 'fleet.vko',
    code: `let hosts = ["web-01", "web-02", "db-01"]

concurrent each $hosts as host {
    net: diagnose { host: $host } as health
    log: info {
        message: "$host: $health.latencyMs ms"
    }
}`,
  },
  {
    file: 'logs.vko',
    code: `log: read { path: "/var/log/auth.log" }
    |> filter: message contains "Failed"
    |> group: by { field: source }
    |> filter: count > 20
    |> notify: team { name: "security" }`,
  },
  {
    file: 'setup.vko',
    code: `let env = {
    root: "/srv/app"
    port: 8080
}

file: ensure { path: "$env.root/config" }
net: allow { port: $env.port }
service: enable { name: "app" } as app`,
  },
];
