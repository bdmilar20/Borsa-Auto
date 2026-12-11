// Generated from the production schema (Supabase `generate_typescript_types`, or
// `npx supabase gen types typescript --project-id djriaznvhxxpmguupaui`). Do not
// edit by hand; regenerate after a migration that adds or changes a table, view
// or function the app reads.


export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[]

export type Database = {
  // Allows to automatically instantiate createClient with right options
  // instead of createClient<Database, { PostgrestVersion: 'XX' }>(URL, KEY)
  __InternalSupabase: {
    PostgrestVersion: "14.5"
  }
  public: {
    Tables: {
      auctions: {
        Row: {
          bat_listing_id: number | null
          bat_model_slug: string | null
          bid_count: number | null
          car_model_id: number | null
          condition_notes: string | null
          created_at: string | null
          currency: string | null
          full_history_docs: boolean | null
          has_reserve: boolean | null
          high_mileage: boolean | null
          id: number
          is_priced: boolean
          location: string | null
          make: string | null
          matching_numbers: boolean | null
          mileage: number | null
          model: string | null
          model_id: number | null
          model_make: string | null
          model_match_confidence: number | null
          model_match_method: string | null
          model_name: string | null
          model_slug: string | null
          modified: boolean | null
          original_engine: boolean | null
          outcome: string | null
          photo_url: string | null
          repainted: boolean | null
          reserve_met: boolean | null
          sold_date: string | null
          sold_price: number | null
          sold_price_usd: number | null
          source: string | null
          title: string | null
          url: string | null
          year: number | null
        }
        ComputedFields: never
        Insert: {
          bat_listing_id?: number | null
          bat_model_slug?: string | null
          bid_count?: number | null
          car_model_id?: number | null
          condition_notes?: string | null
          created_at?: string | null
          currency?: string | null
          full_history_docs?: boolean | null
          has_reserve?: boolean | null
          high_mileage?: boolean | null
          id?: number
          is_priced?: boolean
          location?: string | null
          make?: string | null
          matching_numbers?: boolean | null
          mileage?: number | null
          model?: string | null
          model_id?: number | null
          model_make?: string | null
          model_match_confidence?: number | null
          model_match_method?: string | null
          model_name?: string | null
          model_slug?: string | null
          modified?: boolean | null
          original_engine?: boolean | null
          outcome?: string | null
          photo_url?: string | null
          repainted?: boolean | null
          reserve_met?: boolean | null
          sold_date?: string | null
          sold_price?: number | null
          sold_price_usd?: number | null
          source?: string | null
          title?: string | null
          url?: string | null
          year?: number | null
        }
        Update: {
          bat_listing_id?: number | null
          bat_model_slug?: string | null
          bid_count?: number | null
          car_model_id?: number | null
          condition_notes?: string | null
          created_at?: string | null
          currency?: string | null
          full_history_docs?: boolean | null
          has_reserve?: boolean | null
          high_mileage?: boolean | null
          id?: number
          is_priced?: boolean
          location?: string | null
          make?: string | null
          matching_numbers?: boolean | null
          mileage?: number | null
          model?: string | null
          model_id?: number | null
          model_make?: string | null
          model_match_confidence?: number | null
          model_match_method?: string | null
          model_name?: string | null
          model_slug?: string | null
          modified?: boolean | null
          original_engine?: boolean | null
          outcome?: string | null
          photo_url?: string | null
          repainted?: boolean | null
          reserve_met?: boolean | null
          sold_date?: string | null
          sold_price?: number | null
          sold_price_usd?: number | null
          source?: string | null
          title?: string | null
          url?: string | null
          year?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "auctions_car_model_id_fkey"
            columns: ["car_model_id"]
            isOneToOne: false
            referencedRelation: "car_models"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "auctions_model_id_fkey"
            columns: ["model_id"]
            isOneToOne: false
            referencedRelation: "model_market_stats"
            referencedColumns: ["model_id"]
          },
          {
            foreignKeyName: "auctions_model_id_fkey"
            columns: ["model_id"]
            isOneToOne: false
            referencedRelation: "models"
            referencedColumns: ["id"]
          },
        ]
      }
      car_models: {
        Row: {
          avg_price: number | null
          created_at: string | null
          deal_threshold: number | null
          id: number
          insurance_est: number | null
          maintenance_est: number | null
          make: string | null
          market_sentiment: string | null
          model: string | null
          pct_of_peak: number | null
          peak_price: number | null
          premium_threshold: number | null
          sentiment_text: string | null
          storage_est: number | null
          trend_label: string | null
          why_this_car: string | null
          year_end: number | null
          year_start: number | null
        }
        ComputedFields: never
        Insert: {
          avg_price?: number | null
          created_at?: string | null
          deal_threshold?: number | null
          id: number
          insurance_est?: number | null
          maintenance_est?: number | null
          make?: string | null
          market_sentiment?: string | null
          model?: string | null
          pct_of_peak?: number | null
          peak_price?: number | null
          premium_threshold?: number | null
          sentiment_text?: string | null
          storage_est?: number | null
          trend_label?: string | null
          why_this_car?: string | null
          year_end?: number | null
          year_start?: number | null
        }
        Update: {
          avg_price?: number | null
          created_at?: string | null
          deal_threshold?: number | null
          id?: number
          insurance_est?: number | null
          maintenance_est?: number | null
          make?: string | null
          market_sentiment?: string | null
          model?: string | null
          pct_of_peak?: number | null
          peak_price?: number | null
          premium_threshold?: number | null
          sentiment_text?: string | null
          storage_est?: number | null
          trend_label?: string | null
          why_this_car?: string | null
          year_end?: number | null
          year_start?: number | null
        }
        Relationships: []
      }
      ingest_alerts: {
        Row: {
          checked_at: string
          dispatches: number
          id: number
          job: string
          last_dispatch_at: string | null
          last_dispatch_status: number | null
          last_output_at: string | null
          last_request_id: number | null
          opened_at: string
          resolved_at: string | null
        }
        ComputedFields: never
        Insert: {
          checked_at?: string
          dispatches?: number
          id?: never
          job: string
          last_dispatch_at?: string | null
          last_dispatch_status?: number | null
          last_output_at?: string | null
          last_request_id?: number | null
          opened_at?: string
          resolved_at?: string | null
        }
        Update: {
          checked_at?: string
          dispatches?: number
          id?: never
          job?: string
          last_dispatch_at?: string | null
          last_dispatch_status?: number | null
          last_output_at?: string | null
          last_request_id?: number | null
          opened_at?: string
          resolved_at?: string | null
        }
        Relationships: []
      }
      live_auctions: {
        Row: {
          bat_listing_id: number
          country_code: string | null
          currency: string
          current_bid: number | null
          ends_at: string
          excerpt: string | null
          fetched_at: string
          is_vehicle: boolean | null
          make: string | null
          no_reserve: boolean
          thumbnail_url: string | null
          title: string
          url: string
          year: number | null
        }
        ComputedFields: never
        Insert: {
          bat_listing_id: number
          country_code?: string | null
          currency?: string
          current_bid?: number | null
          ends_at: string
          excerpt?: string | null
          fetched_at?: string
          is_vehicle?: never
          make?: string | null
          no_reserve?: boolean
          thumbnail_url?: string | null
          title: string
          url: string
          year?: number | null
        }
        Update: {
          bat_listing_id?: number
          country_code?: string | null
          currency?: string
          current_bid?: number | null
          ends_at?: string
          excerpt?: string | null
          fetched_at?: string
          is_vehicle?: never
          make?: string | null
          no_reserve?: boolean
          thumbnail_url?: string | null
          title?: string
          url?: string
          year?: number | null
        }
        Relationships: []
      }
      market_indexes: {
        Row: {
          created_at: string | null
          current_value: number | null
          id: number
          index_name: string | null
          segment_label: string | null
          summary: string | null
          trend_direction: string | null
          updated_at: string | null
          yoy_change_pct: number | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string | null
          current_value?: number | null
          id: number
          index_name?: string | null
          segment_label?: string | null
          summary?: string | null
          trend_direction?: string | null
          updated_at?: string | null
          yoy_change_pct?: number | null
        }
        Update: {
          created_at?: string | null
          current_value?: number | null
          id?: number
          index_name?: string | null
          segment_label?: string | null
          summary?: string | null
          trend_direction?: string | null
          updated_at?: string | null
          yoy_change_pct?: number | null
        }
        Relationships: []
      }
      model_aliases: {
        Row: {
          created_at: string
          id: number
          model_id: number
          note: string | null
          pattern: string
          priority: number
          year_max: number | null
          year_min: number | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: never
          model_id: number
          note?: string | null
          pattern: string
          priority?: number
          year_max?: number | null
          year_min?: number | null
        }
        Update: {
          created_at?: string
          id?: never
          model_id?: number
          note?: string | null
          pattern?: string
          priority?: number
          year_max?: number | null
          year_min?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "model_aliases_model_id_fkey"
            columns: ["model_id"]
            isOneToOne: false
            referencedRelation: "model_market_stats"
            referencedColumns: ["model_id"]
          },
          {
            foreignKeyName: "model_aliases_model_id_fkey"
            columns: ["model_id"]
            isOneToOne: false
            referencedRelation: "models"
            referencedColumns: ["id"]
          },
        ]
      }
      model_photos: {
        Row: {
          author: string
          depicts: string
          file_page_url: string
          image_url: string
          licence: string
          licence_url: string | null
          reviewed_at: string
          slug: string
          year_from: number | null
          year_to: number | null
        }
        ComputedFields: never
        Insert: {
          author: string
          depicts: string
          file_page_url: string
          image_url: string
          licence: string
          licence_url?: string | null
          reviewed_at?: string
          slug: string
          year_from?: number | null
          year_to?: number | null
        }
        Update: {
          author?: string
          depicts?: string
          file_page_url?: string
          image_url?: string
          licence?: string
          licence_url?: string | null
          reviewed_at?: string
          slug?: string
          year_from?: number | null
          year_to?: number | null
        }
        Relationships: []
      }
      model_price_drivers: {
        Row: {
          fitted_at: string
          mean_year: number | null
          mileage_elasticity: number
          mileage_raw: number | null
          mileage_se: number | null
          n_miles: number
          n_sales: number
          ref_miles: number | null
          share_foreign_spec: number
          share_long_owned: number
          share_manual: number
          share_no_reserve: number
          share_one_owner: number
          slug: string
        }
        ComputedFields: never
        Insert: {
          fitted_at?: string
          mean_year?: number | null
          mileage_elasticity: number
          mileage_raw?: number | null
          mileage_se?: number | null
          n_miles: number
          n_sales: number
          ref_miles?: number | null
          share_foreign_spec: number
          share_long_owned: number
          share_manual: number
          share_no_reserve: number
          share_one_owner: number
          slug: string
        }
        Update: {
          fitted_at?: string
          mean_year?: number | null
          mileage_elasticity?: number
          mileage_raw?: number | null
          mileage_se?: number | null
          n_miles?: number
          n_sales?: number
          ref_miles?: number | null
          share_foreign_spec?: number
          share_long_owned?: number
          share_manual?: number
          share_no_reserve?: number
          share_one_owner?: number
          slug?: string
        }
        Relationships: []
      }
      model_slug_rules: {
        Row: {
          id: number
          kind: string
          parent_slug: string
          pattern: string
          priority: number
          reason: string | null
          target_make: string | null
          target_model: string
          target_slug: string
        }
        ComputedFields: never
        Insert: {
          id?: number
          kind: string
          parent_slug: string
          pattern: string
          priority?: number
          reason?: string | null
          target_make?: string | null
          target_model: string
          target_slug: string
        }
        Update: {
          id?: number
          kind?: string
          parent_slug?: string
          pattern?: string
          priority?: number
          reason?: string | null
          target_make?: string | null
          target_model?: string
          target_slug?: string
        }
        Relationships: []
      }
      models: {
        Row: {
          body_style: string | null
          chassis_code: string | null
          created_at: string
          display_name: string | null
          id: number
          is_chartable: boolean
          level: string
          name: string
          notes: string | null
          parent_id: number | null
          path: unknown
          production_qty: number | null
          slug: string
          year_end: number | null
          year_start: number | null
        }
        ComputedFields: never
        Insert: {
          body_style?: string | null
          chassis_code?: string | null
          created_at?: string
          display_name?: string | null
          id?: never
          is_chartable?: boolean
          level: string
          name: string
          notes?: string | null
          parent_id?: number | null
          path: unknown
          production_qty?: number | null
          slug: string
          year_end?: number | null
          year_start?: number | null
        }
        Update: {
          body_style?: string | null
          chassis_code?: string | null
          created_at?: string
          display_name?: string | null
          id?: never
          is_chartable?: boolean
          level?: string
          name?: string
          notes?: string | null
          parent_id?: number | null
          path?: unknown
          production_qty?: number | null
          slug?: string
          year_end?: number | null
          year_start?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "models_parent_id_fkey"
            columns: ["parent_id"]
            isOneToOne: false
            referencedRelation: "model_market_stats"
            referencedColumns: ["model_id"]
          },
          {
            foreignKeyName: "models_parent_id_fkey"
            columns: ["parent_id"]
            isOneToOne: false
            referencedRelation: "models"
            referencedColumns: ["id"]
          },
        ]
      }
      price_history: {
        Row: {
          avg_price: number | null
          car_model_id: number | null
          created_at: string | null
          date: string | null
          id: number
          sample_size: number | null
        }
        ComputedFields: never
        Insert: {
          avg_price?: number | null
          car_model_id?: number | null
          created_at?: string | null
          date?: string | null
          id: number
          sample_size?: number | null
        }
        Update: {
          avg_price?: number | null
          car_model_id?: number | null
          created_at?: string | null
          date?: string | null
          id?: number
          sample_size?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "price_history_car_model_id_fkey"
            columns: ["car_model_id"]
            isOneToOne: false
            referencedRelation: "car_models"
            referencedColumns: ["id"]
          },
        ]
      }
      price_model_terms: {
        Row: {
          coef: number
          fitted_at: string
          n: number
          se: number
          term: string
        }
        ComputedFields: never
        Insert: {
          coef: number
          fitted_at?: string
          n: number
          se: number
          term: string
        }
        Update: {
          coef?: number
          fitted_at?: string
          n?: number
          se?: number
          term?: string
        }
        Relationships: []
      }
      similar_cars: {
        Row: {
          car_model_id: number | null
          created_at: string | null
          id: number
          reason: string | null
          similar_model_id: number | null
        }
        ComputedFields: never
        Insert: {
          car_model_id?: number | null
          created_at?: string | null
          id: number
          reason?: string | null
          similar_model_id?: number | null
        }
        Update: {
          car_model_id?: number | null
          created_at?: string | null
          id?: number
          reason?: string | null
          similar_model_id?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "similar_cars_car_model_id_fkey"
            columns: ["car_model_id"]
            isOneToOne: false
            referencedRelation: "car_models"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "similar_cars_similar_model_id_fkey"
            columns: ["similar_model_id"]
            isOneToOne: false
            referencedRelation: "car_models"
            referencedColumns: ["id"]
          },
        ]
      }
      user_garage: {
        Row: {
          created_at: string
          id: string
          model_slug: string
          notes: string | null
          purchase_date: string | null
          purchase_price: number | null
          updated_at: string
          user_id: string
          year: number | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          model_slug: string
          notes?: string | null
          purchase_date?: string | null
          purchase_price?: number | null
          updated_at?: string
          user_id: string
          year?: number | null
        }
        Update: {
          created_at?: string
          id?: string
          model_slug?: string
          notes?: string | null
          purchase_date?: string | null
          purchase_price?: number | null
          updated_at?: string
          user_id?: string
          year?: number | null
        }
        Relationships: []
      }
      user_preferences: {
        Row: {
          budget: string | null
          default_range: string
          density: string
          interests_eras: string[]
          interests_makes: string[]
          layout: NonNullable<Json>
          onboarded_at: string | null
          owned_cars: string[]
          owns_collector_car: string | null
          pinned_indexes: string[]
          updated_at: string
          user_id: string
          uses: string[]
        }
        ComputedFields: never
        Insert: {
          budget?: string | null
          default_range?: string
          density?: string
          interests_eras?: string[]
          interests_makes?: string[]
          layout?: NonNullable<Json>
          onboarded_at?: string | null
          owned_cars?: string[]
          owns_collector_car?: string | null
          pinned_indexes?: string[]
          updated_at?: string
          user_id: string
          uses?: string[]
        }
        Update: {
          budget?: string | null
          default_range?: string
          density?: string
          interests_eras?: string[]
          interests_makes?: string[]
          layout?: NonNullable<Json>
          onboarded_at?: string | null
          owned_cars?: string[]
          owns_collector_car?: string | null
          pinned_indexes?: string[]
          updated_at?: string
          user_id?: string
          uses?: string[]
        }
        Relationships: []
      }
      user_watchlists: {
        Row: {
          created_at: string
          id: string
          model_slugs: string[]
          name: string
          position: number
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          model_slugs?: string[]
          name: string
          position?: number
          updated_at?: string
          user_id: string
        }
        Update: {
          created_at?: string
          id?: string
          model_slugs?: string[]
          name?: string
          position?: number
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      value_impact_factors: {
        Row: {
          car_model_id: number | null
          created_at: string | null
          factor_name: string | null
          id: number
          impact_direction: string | null
          impact_pct: number | null
        }
        ComputedFields: never
        Insert: {
          car_model_id?: number | null
          created_at?: string | null
          factor_name?: string | null
          id: number
          impact_direction?: string | null
          impact_pct?: number | null
        }
        Update: {
          car_model_id?: number | null
          created_at?: string | null
          factor_name?: string | null
          id?: number
          impact_direction?: string | null
          impact_pct?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "value_impact_factors_car_model_id_fkey"
            columns: ["car_model_id"]
            isOneToOne: false
            referencedRelation: "car_models"
            referencedColumns: ["id"]
          },
        ]
      }
      waitlist: {
        Row: {
          comments: string | null
          company: string | null
          created_at: string
          email: string
          holdings: string | null
          id: string
          interests: string[] | null
          marques: string | null
          name: string
          role: string | null
        }
        ComputedFields: never
        Insert: {
          comments?: string | null
          company?: string | null
          created_at?: string
          email: string
          holdings?: string | null
          id?: string
          interests?: string[] | null
          marques?: string | null
          name: string
          role?: string | null
        }
        Update: {
          comments?: string | null
          company?: string | null
          created_at?: string
          email?: string
          holdings?: string | null
          id?: string
          interests?: string[] | null
          marques?: string | null
          name?: string
          role?: string | null
        }
        Relationships: []
      }
    }
    Views: {
      clean_sales: {
        Row: {
          bat_model: string | null
          foreign_spec: boolean | null
          id: number | null
          long_owned: boolean | null
          make: string | null
          manual: boolean | null
          miles: number | null
          model: string | null
          no_reserve: boolean | null
          one_owner: boolean | null
          parent_slug: string | null
          price: number | null
          sale_month: string | null
          slug: string | null
          sold_date: string | null
          year: number | null
        }
        ComputedFields: never
        Insert: {
          bat_model?: string | null
          foreign_spec?: never
          id?: number | null
          long_owned?: never
          make?: string | null
          manual?: never
          miles?: never
          model?: string | null
          no_reserve?: never
          one_owner?: never
          parent_slug?: string | null
          price?: never
          sale_month?: never
          slug?: string | null
          sold_date?: string | null
          year?: number | null
        }
        Update: {
          bat_model?: string | null
          foreign_spec?: never
          id?: number | null
          long_owned?: never
          make?: string | null
          manual?: never
          miles?: never
          model?: string | null
          no_reserve?: never
          one_owner?: never
          parent_slug?: string | null
          price?: never
          sale_month?: never
          slug?: string | null
          sold_date?: string | null
          year?: number | null
        }
        Relationships: []
      }
      collector_car_index: {
        Row: {
          constituents: number | null
          level: number | null
          max_weight_share: number | null
          month_start: string | null
          provisional: boolean | null
          published: boolean | null
          window_sales: number | null
        }
        ComputedFields: never
        Relationships: []
      }
      collector_index_segments: {
        Row: {
          constituents: number | null
          level: number | null
          max_weight_share: number | null
          month_start: string | null
          provisional: boolean | null
          published: boolean | null
          segment: string | null
          window_sales: number | null
        }
        ComputedFields: never
        Relationships: []
      }
      data_quality_by_make: {
        Row: {
          first_year: number | null
          last_year: number | null
          make: string | null
          priced: number | null
          results: number | null
          rule_matched: number | null
          sold: number | null
        }
        ComputedFields: never
        Relationships: []
      }
      data_quality_by_year: {
        Row: {
          indexed: number | null
          priced: number | null
          results: number | null
          sale_year: number | null
          sold: number | null
        }
        ComputedFields: never
        Relationships: []
      }
      data_quality_cells: {
        Row: {
          currency: string | null
          make: string | null
          n: number | null
          priced_flag_disagrees: number | null
          reason_disagrees: number | null
          rule_matched: boolean | null
          sale_year: number | null
          stage: string | null
        }
        ComputedFields: never
        Relationships: []
      }
      data_quality_currencies: {
        Row: {
          currency: string | null
          n: number | null
        }
        ComputedFields: never
        Relationships: []
      }
      data_quality_funnel: {
        Row: {
          n: number | null
          priced_flag_disagrees: number | null
          reason_disagrees: number | null
          stage: string | null
        }
        ComputedFields: never
        Relationships: []
      }
      data_quality_metrics: {
        Row: {
          key: string | null
          value: number | null
        }
        ComputedFields: never
        Relationships: []
      }
      index_make_country: {
        Row: {
          country: string | null
          make: string | null
        }
        ComputedFields: never
        Relationships: []
      }
      index_sales: {
        Row: {
          make: string | null
          price: number | null
          sale_month: string | null
          slug: string | null
        }
        ComputedFields: never
        Insert: {
          make?: string | null
          price?: never
          sale_month?: never
          slug?: string | null
        }
        Update: {
          make?: string | null
          price?: never
          sale_month?: never
          slug?: string | null
        }
        Relationships: []
      }
      index_segment_members: {
        Row: {
          segment: string | null
          slug: string | null
        }
        ComputedFields: never
        Relationships: []
      }
      model_market_stats: {
        Row: {
          avg_price: number | null
          display_name: string | null
          first_sale: string | null
          last_sale: string | null
          level: string | null
          low_price: number | null
          median_price: number | null
          model_id: number | null
          name: string | null
          path: unknown
          peak_price: number | null
          sample_size: number | null
        }
        ComputedFields: never
        Relationships: []
      }
      model_price_stats: {
        Row: {
          first_month: string | null
          last_sale_date: string | null
          make: string | null
          model: string | null
          monthly_count: number[] | null
          monthly_median: number[] | null
          parent_slug: string | null
          sales_12m: number | null
          sales_total: number | null
          slug: string | null
          year_max: number | null
          year_min: number | null
        }
        ComputedFields: never
        Relationships: []
      }
      research_make_index: {
        Row: {
          constituents: number | null
          level: number | null
          make: string | null
          month_start: string | null
          provisional: boolean | null
          published: boolean | null
          window_sales: number | null
        }
        ComputedFields: never
        Relationships: []
      }
      research_price_bands: {
        Row: {
          band: number | null
          key: string | null
          kind: string | null
          period: string | null
          period_start: string | null
          sold: number | null
        }
        ComputedFields: never
        Relationships: []
      }
      research_results: {
        Row: {
          id: number | null
          make: string | null
          outcome: string | null
          price: number | null
          sale_month: string | null
          slug: string | null
        }
        ComputedFields: never
        Relationships: []
      }
      research_scope_members: {
        Row: {
          key: string | null
          kind: string | null
          slug: string | null
        }
        ComputedFields: never
        Relationships: []
      }
      research_stats: {
        Row: {
          bid_to: number | null
          key: string | null
          kind: string | null
          median_price: number | null
          models: number | null
          period: string | null
          period_end: string | null
          period_start: string | null
          sold: number | null
          sold_usd: number | null
        }
        ComputedFields: never
        Relationships: []
      }
      research_top_sales: {
        Row: {
          id: number | null
          key: string | null
          kind: string | null
          make: string | null
          model: string | null
          period: string | null
          period_start: string | null
          price: number | null
          rank: number | null
          slug: string | null
          sold_date: string | null
          title: string | null
          url: string | null
          year: number | null
        }
        ComputedFields: never
        Relationships: []
      }
    }
    Functions: {
      apply_model_slug_rules: {
        Args: { p_from?: number; p_to?: number }
        Returns: number
      }
      classify_auction_model: {
        Args: { p_make: string; p_model: string; p_url: string; p_year: number }
        Returns: {
          confidence: number
          method: string
          model_id: number
        }[]
      }
      comparable_exclusion_reason: { Args: { title: string }; Returns: string }
      data_freshness: {
        Args: Record<PropertyKey, never>
        Returns: {
          expected_every: string
          last_at: string
          source: string
        }[]
      }
      delete_own_account: {
        Args: Record<PropertyKey, never>
        Returns: undefined
      }
      ingest_watchdog: { Args: Record<PropertyKey, never>; Returns: undefined }
      is_collector_car: {
        Args: { make: string; model: string }
        Returns: boolean
      }
      is_comparable_sale: { Args: { title: string }; Returns: boolean }
      is_vehicle_lot: {
        Args: { slug: string; title: string }
        Returns: boolean
      }
      normalize_make: { Args: { make: string }; Returns: string }
      ols_solve: {
        Args: { xtx: number[]; xty: number[] }
        Returns: Record<string, unknown>
      }
      parse_make_from_bat_url: { Args: { url: string }; Returns: string }
      parse_model_from_bat_url: { Args: { url: string }; Returns: string }
      parse_year_from_bat_url: { Args: { url: string }; Returns: number }
      refresh_data_quality: {
        Args: Record<PropertyKey, never>
        Returns: undefined
      }
      refresh_price_model: {
        Args: Record<PropertyKey, never>
        Returns: undefined
      }
      refresh_research: { Args: Record<PropertyKey, never>; Returns: undefined }
      resolve_model: {
        Args: { p_bat_slug: string; p_title: string }
        Returns: {
          make: string
          model: string
          slug: string
        }[]
      }
      text2ltree: { Args: { "": string }; Returns: unknown }
      upsert_model: {
        Args: {
          p_body_style?: string
          p_chassis_code?: string
          p_display_name?: string
          p_level: string
          p_name: string
          p_notes?: string
          p_parent_path: unknown
          p_production_qty?: number
          p_slug: string
          p_year_end?: number
          p_year_start?: number
        }
        Returns: number
      }
    }
    Enums: {
      [_ in never]: never
    }
    CompositeTypes: {
      [_ in never]: never
    }
  }
}

type DatabaseWithoutInternals = Omit<Database, "__InternalSupabase">

type DefaultSchema = DatabaseWithoutInternals[Extract<keyof Database, "public">]

export type Tables<
  DefaultSchemaTableNameOrOptions extends
    | keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])[TableName] extends {
      Row: infer R
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema["Tables"] &
        DefaultSchema["Views"])
    ? (DefaultSchema["Tables"] &
        DefaultSchema["Views"])[DefaultSchemaTableNameOrOptions] extends {
        Row: infer R
      }
      ? R
      : never
    : never

export type TablesInsert<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Insert: infer I
    }
    ? I
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Insert: infer I
      }
      ? I
      : never
    : never

export type TablesUpdate<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Update: infer U
    }
    ? U
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Update: infer U
      }
      ? U
      : never
    : never

export type Enums<
  DefaultSchemaEnumNameOrOptions extends
    | keyof DefaultSchema["Enums"]
    | { schema: keyof DatabaseWithoutInternals },
  EnumName extends (DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never) = never,
> = DefaultSchemaEnumNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"][EnumName]
  : DefaultSchemaEnumNameOrOptions extends keyof DefaultSchema["Enums"]
    ? DefaultSchema["Enums"][DefaultSchemaEnumNameOrOptions]
    : never

export type CompositeTypes<
  PublicCompositeTypeNameOrOptions extends
    | keyof DefaultSchema["CompositeTypes"]
    | { schema: keyof DatabaseWithoutInternals },
  CompositeTypeName extends (PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never) = never,
> = PublicCompositeTypeNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
    ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
    : never

export const Constants = {
  public: {
    Enums: {},
  },
} as const
