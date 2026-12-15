/**
 * DBの型（spec.md 7章のSQLと同じ形）
 *
 * 本来は `npx supabase gen types typescript --local > src/shared/types/database.ts` で作る（spec.md 9章）。
 * 最初の土台ではローカルのSupabase（Docker）がなく生成できなかったため、生成されるのと同じ形で書いてある。
 * ローカルのSupabaseを動かせるようになったら、上のコマンドで作り直して置き換えること。
 */

export type Json = string | number | boolean | null | { [key: string]: Json | undefined } | Json[];

export type Database = {
  public: {
    Tables: {
      sites: {
        Row: {
          id: string;
          name: string;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          name: string;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          id?: string;
          name?: string;
          created_at?: string;
          updated_at?: string;
        };
        Relationships: [];
      };
      plans: {
        Row: {
          id: string;
          site_id: string;
          name: string;
          floor: string;
          original_image_path: string;
          image_path: string;
          width: number;
          height: number;
          corners: Json;
          cal_a_x: number | null;
          cal_a_y: number | null;
          cal_a_x_mm: number | null;
          cal_a_y_mm: number | null;
          cal_b_x: number | null;
          cal_b_y: number | null;
          cal_b_x_mm: number | null;
          cal_b_y_mm: number | null;
          north_deg: number;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          site_id: string;
          name: string;
          floor: string;
          original_image_path: string;
          image_path: string;
          width: number;
          height: number;
          corners: Json;
          cal_a_x?: number | null;
          cal_a_y?: number | null;
          cal_a_x_mm?: number | null;
          cal_a_y_mm?: number | null;
          cal_b_x?: number | null;
          cal_b_y?: number | null;
          cal_b_x_mm?: number | null;
          cal_b_y_mm?: number | null;
          north_deg?: number;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          id?: string;
          site_id?: string;
          name?: string;
          floor?: string;
          original_image_path?: string;
          image_path?: string;
          width?: number;
          height?: number;
          corners?: Json;
          cal_a_x?: number | null;
          cal_a_y?: number | null;
          cal_a_x_mm?: number | null;
          cal_a_y_mm?: number | null;
          cal_b_x?: number | null;
          cal_b_y?: number | null;
          cal_b_x_mm?: number | null;
          cal_b_y_mm?: number | null;
          north_deg?: number;
          created_at?: string;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'plans_site_id_fkey';
            columns: ['site_id'];
            isOneToOne: false;
            referencedRelation: 'sites';
            referencedColumns: ['id'];
          },
        ];
      };
      shot_points: {
        Row: {
          id: string;
          site_id: string;
          plan_id: string;
          name: string;
          x: number;
          y: number;
          planned: boolean;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          site_id: string;
          plan_id: string;
          name: string;
          x: number;
          y: number;
          planned?: boolean;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          id?: string;
          site_id?: string;
          plan_id?: string;
          name?: string;
          x?: number;
          y?: number;
          planned?: boolean;
          created_at?: string;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'shot_points_site_id_plan_id_fkey';
            columns: ['site_id', 'plan_id'];
            isOneToOne: false;
            referencedRelation: 'plans';
            referencedColumns: ['site_id', 'id'];
          },
        ];
      };
      photos: {
        Row: {
          id: string;
          site_id: string;
          shot_point_id: string | null;
          image_path: string;
          thumb_path: string;
          direction_deg: number | null;
          direction_source: string | null;
          taken_at: string;
          label: string | null;
          memo: string;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          site_id: string;
          shot_point_id?: string | null;
          image_path: string;
          thumb_path: string;
          direction_deg?: number | null;
          direction_source?: string | null;
          taken_at: string;
          label?: string | null;
          memo?: string;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          id?: string;
          site_id?: string;
          shot_point_id?: string | null;
          image_path?: string;
          thumb_path?: string;
          direction_deg?: number | null;
          direction_source?: string | null;
          taken_at?: string;
          label?: string | null;
          memo?: string;
          created_at?: string;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'photos_site_id_fkey';
            columns: ['site_id'];
            isOneToOne: false;
            referencedRelation: 'sites';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'photos_site_id_shot_point_id_fkey';
            columns: ['site_id', 'shot_point_id'];
            isOneToOne: false;
            referencedRelation: 'shot_points';
            referencedColumns: ['site_id', 'id'];
          },
        ];
      };
      reports: {
        Row: {
          id: string;
          site_id: string;
          title: string;
          author: string;
          report_date: string;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          site_id: string;
          title: string;
          author?: string;
          report_date: string;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          id?: string;
          site_id?: string;
          title?: string;
          author?: string;
          report_date?: string;
          created_at?: string;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'reports_site_id_fkey';
            columns: ['site_id'];
            isOneToOne: false;
            referencedRelation: 'sites';
            referencedColumns: ['id'];
          },
        ];
      };
      report_photos: {
        Row: {
          report_id: string;
          photo_id: string;
          site_id: string;
          position: number;
          created_at: string;
        };
        Insert: {
          report_id: string;
          photo_id: string;
          site_id: string;
          position: number;
          created_at?: string;
        };
        Update: {
          report_id?: string;
          photo_id?: string;
          site_id?: string;
          position?: number;
          created_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'report_photos_site_id_report_id_fkey';
            columns: ['site_id', 'report_id'];
            isOneToOne: false;
            referencedRelation: 'reports';
            referencedColumns: ['site_id', 'id'];
          },
          {
            foreignKeyName: 'report_photos_site_id_photo_id_fkey';
            columns: ['site_id', 'photo_id'];
            isOneToOne: false;
            referencedRelation: 'photos';
            referencedColumns: ['site_id', 'id'];
          },
        ];
      };
    };
    Views: { [_ in never]: never };
    Functions: { [_ in never]: never };
    Enums: { [_ in never]: never };
    CompositeTypes: { [_ in never]: never };
  };
};

type PublicTables = Database['public']['Tables'];
export type Tables<T extends keyof PublicTables> = PublicTables[T]['Row'];
export type TablesInsert<T extends keyof PublicTables> = PublicTables[T]['Insert'];
export type TablesUpdate<T extends keyof PublicTables> = PublicTables[T]['Update'];
