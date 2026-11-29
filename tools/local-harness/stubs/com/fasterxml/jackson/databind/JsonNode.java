package com.fasterxml.jackson.databind;
import java.util.*;
public class JsonNode implements Iterable<JsonNode> {
  public final Object tree; final boolean missing;
  public JsonNode(Object t){tree=t;missing=false;}
  JsonNode(){tree=null;missing=true;}
  public boolean has(String f){ return tree instanceof Map<?,?> m && m.containsKey(f); }
  public boolean hasNonNull(String f){ return tree instanceof Map<?,?> m && m.get(f)!=null; }
  public JsonNode get(String f){ return has(f) ? new JsonNode(((Map<?,?>)tree).get(f)) : null; }
  public JsonNode get(int i){ return tree instanceof List<?> l && i<l.size() ? new JsonNode(l.get(i)) : null; }
  public JsonNode path(String f){ return has(f) ? new JsonNode(((Map<?,?>)tree).get(f)) : new JsonNode(); }
  public String asText(){ return tree==null||tree instanceof Map||tree instanceof List ? "" : String.valueOf(tree); }
  public double asDouble(double d){ if(tree instanceof Number n) return n.doubleValue(); if(tree instanceof String s){ try{return Double.parseDouble(s);}catch(Exception e){return d;} } return d; }
  public int size(){ return tree instanceof List<?> l ? l.size() : tree instanceof Map<?,?> m ? m.size() : 0; }
  public Iterator<JsonNode> iterator(){ List<JsonNode> l=new ArrayList<>(); if(tree instanceof List<?> x) for(Object o:x) l.add(new JsonNode(o)); return l.iterator(); }
}
