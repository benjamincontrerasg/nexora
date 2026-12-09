CREATE TABLE `agent_allowed_tools` (
	`agent_id` text NOT NULL,
	`tool_id` text NOT NULL,
	PRIMARY KEY(`agent_id`, `tool_id`),
	FOREIGN KEY (`agent_id`) REFERENCES `agents`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE TABLE `agent_communications` (
	`agent_id` text NOT NULL,
	`target_agent_id` text NOT NULL,
	PRIMARY KEY(`agent_id`, `target_agent_id`),
	FOREIGN KEY (`agent_id`) REFERENCES `agents`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`target_agent_id`) REFERENCES `agents`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE TABLE `agent_memories` (
	`id` text PRIMARY KEY NOT NULL,
	`agent_id` text NOT NULL,
	`content` text NOT NULL,
	`metadata` text,
	`embedding` text NOT NULL,
	`created_at` text NOT NULL,
	FOREIGN KEY (`agent_id`) REFERENCES `agents`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE TABLE `agents` (
	`id` text PRIMARY KEY NOT NULL,
	`name` text NOT NULL,
	`description` text NOT NULL,
	`role` text NOT NULL,
	`provider_id` text NOT NULL,
	`model_id` text NOT NULL,
	`system_prompt` text NOT NULL,
	`temperature` real DEFAULT 0.7 NOT NULL,
	`max_iterations` integer DEFAULT 10 NOT NULL,
	`status` text DEFAULT 'idle' NOT NULL,
	`avatar_url` text,
	`total_runs` integer DEFAULT 0 NOT NULL,
	`avg_duration_sec` real DEFAULT 0 NOT NULL,
	`total_tokens` integer DEFAULT 0 NOT NULL,
	`success_rate` real DEFAULT 100 NOT NULL,
	`created_at` text NOT NULL,
	`updated_at` text NOT NULL,
	FOREIGN KEY (`provider_id`) REFERENCES `providers`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE TABLE `approvals` (
	`id` text PRIMARY KEY NOT NULL,
	`execution_id` text,
	`conversation_id` text,
	`tool_id` text NOT NULL,
	`tool_name` text NOT NULL,
	`agent_id` text NOT NULL,
	`agent_name` text NOT NULL,
	`action_description` text NOT NULL,
	`payload` text NOT NULL,
	`status` text DEFAULT 'pending' NOT NULL,
	`requested_at` text NOT NULL,
	`responded_at` text
);
--> statement-breakpoint
CREATE TABLE `audit_logs` (
	`id` text PRIMARY KEY NOT NULL,
	`user_id` text,
	`user_email` text,
	`action` text NOT NULL,
	`resource` text NOT NULL,
	`ip` text,
	`status` text DEFAULT 'success' NOT NULL,
	`details` text,
	`timestamp` text NOT NULL
);
--> statement-breakpoint
CREATE TABLE `conversations` (
	`id` text PRIMARY KEY NOT NULL,
	`title` text NOT NULL,
	`participant_agent_ids` text NOT NULL,
	`active_agent_id` text,
	`status` text DEFAULT 'idle' NOT NULL,
	`current_delegation_path` text,
	`created_at` text NOT NULL,
	`updated_at` text NOT NULL
);
--> statement-breakpoint
CREATE TABLE `execution_logs` (
	`id` text PRIMARY KEY NOT NULL,
	`execution_id` text NOT NULL,
	`timestamp` text NOT NULL,
	`level` text NOT NULL,
	`source` text NOT NULL,
	`message` text NOT NULL,
	FOREIGN KEY (`execution_id`) REFERENCES `workflow_executions`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE TABLE `execution_steps` (
	`id` text PRIMARY KEY NOT NULL,
	`execution_id` text NOT NULL,
	`node_id` text,
	`name` text NOT NULL,
	`type` text NOT NULL,
	`agent_or_tool_name` text,
	`status` text DEFAULT 'pending' NOT NULL,
	`started_at` text NOT NULL,
	`completed_at` text,
	`duration_ms` integer,
	`tokens_used` integer,
	`output_summary` text,
	`logs` text,
	`error` text,
	FOREIGN KEY (`execution_id`) REFERENCES `workflow_executions`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE TABLE `mcp_logs` (
	`id` text PRIMARY KEY NOT NULL,
	`server_id` text NOT NULL,
	`timestamp` text NOT NULL,
	`level` text NOT NULL,
	`message` text NOT NULL,
	FOREIGN KEY (`server_id`) REFERENCES `mcp_servers`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE TABLE `mcp_servers` (
	`id` text PRIMARY KEY NOT NULL,
	`name` text NOT NULL,
	`description` text NOT NULL,
	`transport` text NOT NULL,
	`command_or_endpoint` text NOT NULL,
	`args` text,
	`env` text,
	`allowed_directories` text,
	`status` text DEFAULT 'pending_validation' NOT NULL,
	`is_activated` integer DEFAULT false NOT NULL,
	`error` text,
	`created_at` text NOT NULL,
	`updated_at` text NOT NULL
);
--> statement-breakpoint
CREATE TABLE `mcp_tool_assignments` (
	`tool_id` text NOT NULL,
	`agent_id` text NOT NULL,
	PRIMARY KEY(`tool_id`, `agent_id`),
	FOREIGN KEY (`tool_id`) REFERENCES `mcp_tools`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`agent_id`) REFERENCES `agents`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE TABLE `mcp_tools` (
	`id` text PRIMARY KEY NOT NULL,
	`server_id` text NOT NULL,
	`name` text NOT NULL,
	`description` text NOT NULL,
	`input_schema` text NOT NULL,
	`is_write_operation` integer DEFAULT false NOT NULL,
	`requires_approval` integer DEFAULT true NOT NULL,
	FOREIGN KEY (`server_id`) REFERENCES `mcp_servers`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE TABLE `messages` (
	`id` text PRIMARY KEY NOT NULL,
	`conversation_id` text NOT NULL,
	`sender_type` text NOT NULL,
	`sender_id` text,
	`sender_name` text NOT NULL,
	`sender_role` text,
	`content` text NOT NULL,
	`timestamp` text NOT NULL,
	`status` text,
	`thought_trace` text,
	`delegation` text,
	`approval_request_id` text,
	FOREIGN KEY (`conversation_id`) REFERENCES `conversations`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE TABLE `models` (
	`id` text PRIMARY KEY NOT NULL,
	`provider_id` text NOT NULL,
	`name` text NOT NULL,
	`context_window` integer NOT NULL,
	`max_output_tokens` integer NOT NULL,
	`input_price_per_million` real NOT NULL,
	`output_price_per_million` real NOT NULL,
	`supports_streaming` integer DEFAULT true NOT NULL,
	`supports_tool_calling` integer DEFAULT true NOT NULL,
	`is_default` integer DEFAULT false NOT NULL,
	FOREIGN KEY (`provider_id`) REFERENCES `providers`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE TABLE `providers` (
	`id` text PRIMARY KEY NOT NULL,
	`name` text NOT NULL,
	`description` text NOT NULL,
	`logo` text NOT NULL,
	`badge` text NOT NULL,
	`status` text DEFAULT 'disconnected' NOT NULL,
	`default_model_id` text NOT NULL,
	`has_api_key` integer DEFAULT false NOT NULL,
	`encrypted_api_key` text,
	`api_endpoint` text,
	`latency_ms` integer,
	`last_tested` text,
	`rate_limit_requests_per_min` integer,
	`rate_limit_tokens_per_min` integer,
	`created_at` text NOT NULL,
	`updated_at` text NOT NULL
);
--> statement-breakpoint
CREATE TABLE `settings` (
	`id` text PRIMARY KEY DEFAULT 'default' NOT NULL,
	`data` text NOT NULL,
	`updated_at` text NOT NULL
);
--> statement-breakpoint
CREATE TABLE `token_usage` (
	`id` text PRIMARY KEY NOT NULL,
	`provider_id` text NOT NULL,
	`agent_id` text,
	`tokens` integer NOT NULL,
	`cost_usd` real NOT NULL,
	`timestamp` text NOT NULL,
	`execution_id` text
);
--> statement-breakpoint
CREATE TABLE `tool_executions` (
	`id` text PRIMARY KEY NOT NULL,
	`message_id` text,
	`tool_id` text NOT NULL,
	`tool_name` text NOT NULL,
	`server_name` text NOT NULL,
	`is_write_operation` integer DEFAULT false NOT NULL,
	`input` text NOT NULL,
	`output` text,
	`status` text DEFAULT 'pending' NOT NULL,
	`execution_time_ms` integer,
	`requires_approval` integer DEFAULT true NOT NULL,
	`approval_id` text,
	`error` text,
	FOREIGN KEY (`message_id`) REFERENCES `messages`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`approval_id`) REFERENCES `approvals`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE TABLE `users` (
	`id` text PRIMARY KEY NOT NULL,
	`email` text NOT NULL,
	`name` text NOT NULL,
	`role` text DEFAULT 'developer' NOT NULL,
	`password_hash` text NOT NULL,
	`organization_id` text DEFAULT 'org-default' NOT NULL,
	`created_at` text NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX `users_email_unique` ON `users` (`email`);--> statement-breakpoint
CREATE TABLE `workflow_executions` (
	`id` text PRIMARY KEY NOT NULL,
	`workflow_id` text NOT NULL,
	`workflow_name` text NOT NULL,
	`status` text DEFAULT 'running' NOT NULL,
	`started_at` text NOT NULL,
	`finished_at` text,
	`duration_ms` integer,
	`triggered_by` text NOT NULL,
	`total_tokens` integer DEFAULT 0 NOT NULL,
	`estimated_cost_usd` real DEFAULT 0 NOT NULL,
	`responsible_agent_id` text,
	`responsible_agent_name` text,
	`tools_used` text NOT NULL,
	`error_message` text,
	FOREIGN KEY (`workflow_id`) REFERENCES `workflows`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE TABLE `workflows` (
	`id` text PRIMARY KEY NOT NULL,
	`name` text NOT NULL,
	`description` text NOT NULL,
	`version` text DEFAULT '1.0.0' NOT NULL,
	`nodes` text NOT NULL,
	`edges` text NOT NULL,
	`status` text DEFAULT 'draft' NOT NULL,
	`runs_count` integer DEFAULT 0 NOT NULL,
	`avg_runtime_sec` real DEFAULT 0 NOT NULL,
	`success_rate` real DEFAULT 100 NOT NULL,
	`created_at` text NOT NULL,
	`updated_at` text NOT NULL,
	`last_executed_at` text
);
